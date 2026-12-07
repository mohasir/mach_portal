import { TRPCError } from '@trpc/server';
import {
  normalizeEventTime,
  paginationMeta,
  type AssignStaffInput,
  type CheckRescheduleQuery,
  type EventsCalendarQuery,
  type EventsListQuery,
  type RemoveStaffInput,
  type RescheduleEventInput,
  type UpdateEventSelectionsInput,
} from '@repo/schemas';
import type { AfterCommit } from '../../core/trpc/tenantCtx';
import { runInBackground } from '../../lib/background';
import { AppError, ErrorCodes, type ErrorCode } from '../../lib/errors';
import { getStorageProvider, type StorageProvider } from '../../lib/storage';
import { todayInBusinessTimezone } from '../../lib/utils/date';
import { ConfigRepository } from '../config/config.repository';
import { NotificationsRepository } from '../notifications/notifications.repository';
import type {
  EventRescheduledData,
  NotificationActor,
} from '../notifications/notifications.resource';
import { QuotesRepository } from '../quotes/quotes.repository';
import { quoteAvailabilityConflictResource } from '../quotes/quotes.resource';
import { RescheduleReasonsRepository } from '../rescheduleReasons/rescheduleReasons.repository';
import { validateLineSelections } from '../quotes/quotes.validation';
import { StaffRepository } from '../staff/staff.repository';
import { EventsRepository } from './events.repository';
import {
  eventCalendarItemResource,
  eventCollectionResource,
  eventResource,
  buildEventDetail,
} from './events.resource';

function notFound() {
  return new TRPCError({ code: 'NOT_FOUND', cause: new AppError(ErrorCodes.event.NOT_FOUND) });
}
function badRequest(code: ErrorCode) {
  return new TRPCError({ code: 'BAD_REQUEST', cause: new AppError(code) });
}
function invalidSelections() {
  return new TRPCError({
    code: 'BAD_REQUEST',
    cause: new AppError(ErrorCodes.event.INVALID_SELECTIONS),
  });
}

export class EventsService {
  constructor(
    private repo: EventsRepository,
    private quotesRepo: QuotesRepository,
    private configRepo: ConfigRepository,
    private rescheduleReasonsRepo: RescheduleReasonsRepository,
    private notificationsRepo: NotificationsRepository,
    private staffRepo: StaffRepository,
    private afterCommit: AfterCommit,
    private storage: StorageProvider = getStorageProvider(),
  ) {}

  // The DB delete is the source of truth: the files go only once it has committed, so a rolled
  // back request never loses them, and a failed delete only leaves a harmless orphan, logged.
  private deleteFilesAfterCommit(keys: string[]) {
    this.afterCommit(() => {
      for (const key of keys) {
        runInBackground('storage delete failed', () => this.storage.delete(key));
      }
    });
  }

  // Blocks any mutation on an event whose quote is archived, for every role/scope —
  // and, additionally, 404s scope 'own' (scopeFor) callers instead of
  // leaking that an event exists for a quote they neither created nor are assigned to.
  private async assertAccessible(eventId: string, ownerId?: string) {
    if (!(await this.repo.isAccessible(eventId, ownerId))) throw notFound();
  }

  async list(query: EventsListQuery, ownerId?: string) {
    const { items, total, paginate, page, pageSize } = await this.repo.findPaginated(
      query,
      ownerId,
    );
    const resource = eventCollectionResource(items);
    if (!paginate) return { items: resource };
    return { items: resource, pagination: paginationMeta(total, page, pageSize) };
  }

  async calendar(query: EventsCalendarQuery, ownerId?: string) {
    const rows = await this.repo.findCalendarRange(query, ownerId);
    return rows.map(eventCalendarItemResource);
  }

  async getById(id: string, ownerId?: string) {
    const [result, appRow] = await Promise.all([
      this.repo.findById(id, ownerId),
      this.configRepo.findAppSettings(),
    ]);
    if (!result) throw notFound();
    return buildEventDetail(
      result.eventRow,
      result.lineRows,
      result.optionRows,
      result.selectionsIncomplete,
      result.staffRows,
      result.paymentRows,
      result.attachmentRows,
      result.historyRows,
      result.rescheduleRows,
      appRow?.optionsSelectionDeadlineDays ?? 0,
    );
  }

  private async findReschedulable(eventId: string, ownerId?: string) {
    await this.assertAccessible(eventId, ownerId);
    const event = await this.repo.findForReschedule(eventId);
    if (!event) throw notFound();
    return event;
  }

  async checkReschedule(input: CheckRescheduleQuery, ownerId?: string) {
    const event = await this.findReschedulable(input.eventId, ownerId);
    const [staffConflicts, bookings] = await Promise.all([
      this.repo.findStaffConflicts(event.id, input.eventDate),
      input.eventTime
        ? this.quotesRepo.findByDateTime(input.eventDate, input.eventTime, event.quoteId)
        : this.quotesRepo.findByDate(input.eventDate, event.quoteId),
    ]);
    return { staffConflicts, eventConflicts: bookings.map(quoteAvailabilityConflictResource) };
  }

  async reschedule(
    input: RescheduleEventInput,
    userId: string,
    actor: NotificationActor,
    ownerId?: string,
  ) {
    const event = await this.findReschedulable(input.eventId, ownerId);
    if (event.completedAt || event.quoteCancelled) {
      throw badRequest(ErrorCodes.event.NOT_RESCHEDULABLE);
    }
    if (input.eventDate < todayInBusinessTimezone()) {
      throw badRequest(ErrorCodes.event.DATE_IN_PAST);
    }
    const toTime = input.eventTime ?? null;
    if (
      input.eventDate === event.eventDate &&
      normalizeEventTime(toTime) === normalizeEventTime(event.eventTime)
    ) {
      throw badRequest(ErrorCodes.event.SAME_SCHEDULE);
    }

    const reason = await this.rescheduleReasonsRepo.findById(input.reasonId);
    if (!reason) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        cause: new AppError(ErrorCodes.rescheduleReason.NOT_FOUND),
      });
    }
    if (!reason.isActive) throw badRequest(ErrorCodes.rescheduleReason.INACTIVE);
    if (reason.requiresNote && !input.note) throw badRequest(ErrorCodes.event.NOTE_REQUIRED);

    const conflicts = await this.repo.findStaffConflicts(event.id, input.eventDate);
    const updated = await this.repo.reschedule({
      eventId: event.id,
      quoteId: event.quoteId,
      from: { date: event.eventDate, time: event.eventTime },
      to: { date: input.eventDate, time: toTime },
      reasonId: reason.id,
      reasonName: reason.name,
      note: input.note,
      staffConflicts: [
        ...new Map(conflicts.map(({ staffId, name }) => [staffId, { staffId, name }])).values(),
      ],
      userId,
    });
    if (!updated) throw notFound();

    const data: EventRescheduledData = {
      source: 'user',
      actor,
      quoteNumber: event.quoteNumber,
      clientName: event.clientName,
      fromDate: event.eventDate,
      toDate: input.eventDate,
      toTime,
    };
    await this.notificationsRepo.create({
      type: 'event_rescheduled',
      data,
      entityType: 'event',
      entityId: event.id,
      excludedUserId: userId,
    });
    return eventResource(updated);
  }

  async updateSelections(
    eventId: string,
    input: UpdateEventSelectionsInput,
    userId: string,
    ownerId?: string,
  ) {
    await this.assertAccessible(eventId, ownerId);
    const event = await this.repo.findForSelectionsUpdate(eventId);
    if (!event) throw notFound();
    await this.assertOpen(eventId);

    const { lineRows: quoteLines, optionRows } = await this.quotesRepo.findLinesWithOptions(
      event.quoteId,
    );
    const byLineId = new Map(input.selections.map((s) => [s.quoteLineId, s]));
    const productIdByLineId = new Map(quoteLines.map((l) => [l.id, l.productId]));

    // Every quoteLineId sent must actually belong to this event's quote.
    for (const lineId of byLineId.keys()) {
      if (!productIdByLineId.has(lineId)) throw invalidSelections();
    }

    const ctx = await this.quotesRepo.loadCatalogContext(quoteLines.map((l) => l.productId));
    const grouped = new Map<string, typeof input.selections>();
    for (const selection of input.selections) {
      const arr = grouped.get(selection.quoteLineId) ?? [];
      arr.push(selection);
      grouped.set(selection.quoteLineId, arr);
    }
    for (const [lineId, selections] of grouped) {
      const productId = productIdByLineId.get(lineId)!;
      const kept = new Set(
        optionRows.filter((row) => row.quoteLineId === lineId).map((row) => row.optionId),
      );
      if (!validateLineSelections(productId, selections, ctx, kept)) throw invalidSelections();
    }

    const updated = await this.repo.updateSelections(eventId, input.selections, userId);
    if (!updated) throw notFound();
    return eventResource(updated);
  }

  async markCompleted(id: string, userId: string, ownerId?: string) {
    await this.assertAccessible(id, ownerId);
    const updated = await this.repo.markCompleted(id, userId);
    if (!updated) throw notFound();
    return eventResource(updated);
  }

  private async assertOpen(eventId: string) {
    if (await this.repo.isClosed(eventId)) throw badRequest(ErrorCodes.event.CLOSED);
  }

  async assignStaff(input: AssignStaffInput, userId: string, ownerId?: string) {
    await this.assertAccessible(input.eventId, ownerId);
    await this.assertOpen(input.eventId);
    // event_staff has no tenant-aware FK, so the staff id must be resolved inside the tenant.
    if (!(await this.staffRepo.findById(input.staffId))) {
      throw new TRPCError({ code: 'NOT_FOUND', cause: new AppError(ErrorCodes.staff.NOT_FOUND) });
    }
    const alreadyAssigned = await this.repo.isStaffAssigned(input.eventId, input.staffId);
    if (alreadyAssigned) {
      throw new TRPCError({
        code: 'CONFLICT',
        cause: new AppError(ErrorCodes.eventStaff.ALREADY_ASSIGNED),
      });
    }
    return this.repo.assignStaff(input, userId);
  }

  async removeStaff(input: RemoveStaffInput, userId: string, ownerId?: string) {
    await this.assertAccessible(input.eventId, ownerId);
    await this.assertOpen(input.eventId);
    const removed = await this.repo.removeStaff(input, userId);
    if (!removed) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        cause: new AppError(ErrorCodes.eventStaff.NOT_FOUND),
      });
    }
    return removed;
  }
}
