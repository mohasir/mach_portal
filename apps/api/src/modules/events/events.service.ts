import { randomUUID } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import {
  normalizeEventTime,
  paginationMeta,
  type AssignStaffInput,
  type CheckRescheduleQuery,
  type EventsCalendarQuery,
  type EventsListQuery,
  type RegisterEventPaymentInput,
  type RemoveEventPaymentAttachmentInput,
  type RemoveStaffInput,
  type RescheduleEventInput,
  type UpdateEventSelectionsInput,
} from '@repo/schemas';
import type { AfterCommit } from '../../core/trpc/tenantCtx';
import type { TenantRunner, Tx } from '../../db';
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
  eventPaymentAttachmentResource,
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

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

// Structural subset of Express.Multer.File — avoids leaking the multer/Express
// ambient namespace into this file's type surface (walked transitively by any
// consumer of `AppRouter`, which doesn't have `@types/multer` in scope).
export type UploadedPaymentAttachmentFile = {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
};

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

    const quoteLines = await this.quotesRepo.findLinesByQuoteId(event.quoteId);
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
      if (!validateLineSelections(productId, selections, ctx)) throw invalidSelections();
    }

    const updated = await this.repo.updateSelections(eventId, input.selections, userId);
    if (!updated) throw notFound();
    return eventResource(updated);
  }

  async registerPayment(
    id: string,
    input: RegisterEventPaymentInput,
    createdById: string | null,
    ownerId?: string,
  ) {
    await this.assertAccessible(id, ownerId);
    const result = await this.repo.registerPayment(id, input, createdById);
    if (result === undefined) throw notFound();
    if (result === 'method-not-found') {
      throw new TRPCError({
        code: 'NOT_FOUND',
        cause: new AppError(ErrorCodes.paymentMethod.NOT_FOUND),
      });
    }
    if (result === 'method-inactive') {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        cause: new AppError(ErrorCodes.paymentMethod.INACTIVE),
      });
    }
    if (result === 'exceeds-balance') {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        cause: new AppError(ErrorCodes.eventPayment.EXCEEDS_BALANCE),
      });
    }
    return { ok: true };
  }

  async removePaymentAttachment(input: RemoveEventPaymentAttachmentInput, ownerId?: string) {
    await this.assertAccessible(input.eventId, ownerId);
    const deleted = await this.repo.deleteAttachment(input.eventId, input.attachmentId);
    if (!deleted) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        cause: new AppError(ErrorCodes.eventPayment.ATTACHMENT_NOT_FOUND),
      });
    }
    this.deleteFilesAfterCommit([deleted.key]);
    return { ok: true };
  }

  async removePayment(eventId: string, paymentId: string, userId: string, ownerId?: string) {
    await this.assertAccessible(eventId, ownerId);
    const result = await this.repo.removePayment(eventId, paymentId, userId);
    if (!result) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        cause: new AppError(ErrorCodes.eventPayment.NOT_FOUND),
      });
    }
    this.deleteFilesAfterCommit(result.attachmentKeys);
    return { ok: true };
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

// Holds no connection during the upload: the payment is resolved in one short tenant transaction,
// the file goes to storage outside any, and the row is saved in another.
export class PaymentAttachmentUploader {
  constructor(
    private runInTenant: TenantRunner,
    private repositoryFor: (tx: Tx) => EventsRepository,
    private storage: StorageProvider = getStorageProvider(),
  ) {}

  // Called only from the raw Express upload route (multipart) — throws a bare
  // AppError, not TRPCError, since that transport has no tRPC errorFormatter.
  async add(
    paymentId: string,
    file: UploadedPaymentAttachmentFile,
    uploadedById: string | null,
    ownerId?: string,
  ) {
    const tenantId = await this.runInTenant(async (tx) => {
      const repo = this.repositoryFor(tx);
      const payment = await repo.findPaymentById(paymentId);
      // Same answer for a payment outside the caller's scope as for a missing one.
      if (!payment || !(await repo.isAccessible(payment.eventId, ownerId))) {
        throw new AppError(ErrorCodes.eventPayment.NOT_FOUND, undefined, 404);
      }
      return repo.tenantId;
    });

    const ext = EXTENSION_BY_MIME[file.mimetype] ?? 'bin';
    // Older attachments keep the unprefixed key they were stored with; every read and delete
    // goes through the stored key, never a rebuilt one.
    const key = `tenant/${tenantId}/event-payments/${randomUUID()}.${ext}`;
    const { url } = await this.storage.upload({
      key,
      body: file.buffer,
      contentType: file.mimetype,
    });

    let row: Awaited<ReturnType<EventsRepository['createAttachment']>>;
    try {
      row = await this.runInTenant((tx) =>
        this.repositoryFor(tx).createAttachment({
          paymentId,
          key,
          url,
          fileName: file.originalname,
          mimeType: file.mimetype,
          size: file.size,
          createdById: uploadedById,
        }),
      );
    } catch (err) {
      // Best effort: without a row nothing references the object, so it would only leak space.
      await this.storage
        .delete(key)
        .catch((cleanupErr) => console.error('storage delete failed', cleanupErr));
      throw err;
    }
    // The insert's returning row has no join to `user` — the immediate upload response
    // doesn't need the uploader's display name; the frontend refetches via `getById`
    // (which does join it) right after, so this only affects this one response's shape.
    return eventPaymentAttachmentResource({ ...row!, createdByName: null });
  }
}
