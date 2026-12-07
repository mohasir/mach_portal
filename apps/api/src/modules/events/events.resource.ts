import { events } from '../../db/schema';
import { subtractDays } from '../../lib/utils/date';
import {
  buildQuoteLineDetails,
  type PublicQuoteLine,
  type PublicQuoteLineOption,
} from '../quotes/quotes.resource';
import {
  derivePaymentStatus,
  quotePaymentsResource,
  type PaymentAttachmentRow,
  type PaymentRow,
} from '../payments/payments.resource';

export const publicEventColumns = {
  id: events.id,
  quoteId: events.quoteId,
  clientId: events.clientId,
  eventTypeId: events.eventTypeId,
  eventDate: events.eventDate,
  eventTime: events.eventTime,
  country: events.country,
  region: events.region,
  locality: events.locality,
  address: events.address,
  totalAmount: events.totalAmount,
  notes: events.notes,
  completedAt: events.completedAt,
  selectionsConfirmedAt: events.selectionsConfirmedAt,
  selectionsConfirmedById: events.selectionsConfirmedById,
  createdAt: events.createdAt,
  updatedAt: events.updatedAt,
} as const;

export type PublicEvent = Pick<typeof events.$inferSelect, keyof typeof publicEventColumns>;

export const eventResource = (row: PublicEvent) => ({ ...row });
export type EventResource = ReturnType<typeof eventResource>;

export type EventStatus = 'upcoming' | 'completed' | 'cancelled';

const deriveStatus = (row: { completedAt: Date | null; quoteCancelled: boolean }): EventStatus =>
  row.quoteCancelled ? 'cancelled' : row.completedAt ? 'completed' : 'upcoming';

export type EventWithNames = PublicEvent & {
  clientName: string;
  eventTypeName: string | null;
  eventTypeColor: string | null;
  quoteNumber: string;
  quoteCancelled: boolean;
  quoteTotal: number;
  quoteCreatedAt: Date;
  totalPaid: number;
  createdByName: string | null;
  assignedToName: string | null;
  staff?: EventStaffRow[];
};

export const eventListItemResource = (row: EventWithNames) => ({
  id: row.id,
  quoteId: row.quoteId,
  quoteNumber: row.quoteNumber,
  clientId: row.clientId,
  clientName: row.clientName,
  eventTypeId: row.eventTypeId,
  eventTypeName: row.eventTypeName,
  eventDate: row.eventDate,
  eventTime: row.eventTime,
  country: row.country,
  region: row.region,
  locality: row.locality,
  address: row.address,
  totalAmount: row.totalAmount,
  notes: row.notes,
  status: deriveStatus(row),
  paymentStatus: derivePaymentStatus(row.quoteTotal, row.totalPaid),
  createdByName: row.createdByName,
  assignedToName: row.assignedToName,
  staff: row.staff ?? [],
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export const eventCollectionResource = (rows: EventWithNames[]) => rows.map(eventListItemResource);
export type EventListItemResource = ReturnType<typeof eventListItemResource>;

export type EventCalendarRow = Pick<
  EventWithNames,
  | 'id'
  | 'eventDate'
  | 'eventTime'
  | 'clientName'
  | 'eventTypeName'
  | 'eventTypeColor'
  | 'completedAt'
  | 'quoteCancelled'
>;

export const eventCalendarItemResource = (row: EventCalendarRow) => ({
  id: row.id,
  eventDate: row.eventDate,
  eventTime: row.eventTime,
  clientName: row.clientName,
  eventTypeName: row.eventTypeName,
  eventTypeColor: row.eventTypeColor,
  status: deriveStatus(row),
});
export type EventCalendarItemResource = ReturnType<typeof eventCalendarItemResource>;

export type EventStaffRow = {
  id: string;
  staffId: string;
  staffName: string;
  role: string | null;
  assignedAt: Date;
};

export type StaffConflictRow = {
  staffId: string;
  name: string;
  conflictingEvent: { id: string; quoteNumber: string; eventTime: string | null };
};

export type ScheduleSnapshot = { date: string | null; time: string | null };

export type RescheduleWrite = {
  eventId: string;
  quoteId: string;
  from: ScheduleSnapshot;
  to: { date: string; time: string | null };
  reasonId: string;
  reasonName: string;
  note?: string;
  staffConflicts: { staffId: string; name: string }[];
  userId: string;
};

export type EventRescheduleRow = {
  id: string;
  fromDate: string | null;
  fromTime: string | null;
  toDate: string;
  toTime: string | null;
  reasonName: string;
  note: string | null;
  staffConflicts: { staffId: string; name: string }[];
  rescheduledByName: string | null;
  rescheduledAt: Date;
};

export const eventRescheduleResource = (row: EventRescheduleRow) => ({
  id: row.id,
  fromDate: row.fromDate,
  fromTime: row.fromTime,
  toDate: row.toDate,
  toTime: row.toTime,
  reasonName: row.reasonName,
  note: row.note,
  staffConflicts: row.staffConflicts,
  rescheduledByName: row.rescheduledByName,
  rescheduledAt: row.rescheduledAt,
});
export type EventRescheduleResource = ReturnType<typeof eventRescheduleResource>;

export type EventHistoryRow = {
  id: string;
  type: string;
  data: unknown;
  changedByName: string | null;
  changedAt: Date;
};

export const eventHistoryResource = (row: EventHistoryRow) => ({
  id: row.id,
  type: row.type,
  data: row.data,
  changedByName: row.changedByName,
  changedAt: row.changedAt,
});
export type EventHistoryResource = ReturnType<typeof eventHistoryResource>;

export const buildEventDetail = (
  eventRow: EventWithNames,
  lineRows: PublicQuoteLine[],
  optionRows: PublicQuoteLineOption[],
  selectionsIncomplete: boolean,
  staffRows: EventStaffRow[],
  paymentRows: PaymentRow[],
  attachmentRows: PaymentAttachmentRow[],
  historyRows: EventHistoryRow[],
  rescheduleRows: EventRescheduleRow[],
  optionsSelectionDeadlineDays: number,
) => {
  const { payments, totalPaid, paymentStatus } = quotePaymentsResource(
    eventRow.quoteTotal,
    paymentRows,
    attachmentRows,
  );
  const selectionsPending =
    selectionsIncomplete && !eventRow.completedAt && !eventRow.quoteCancelled;
  return {
    ...eventListItemResource(eventRow),
    quoteCreatedAt: eventRow.quoteCreatedAt,
    lines: buildQuoteLineDetails(lineRows, optionRows),
    staff: staffRows,
    payments,
    totalPaid,
    paymentStatus,
    selectionsPending,
    selectionsDeadline:
      selectionsPending && eventRow.eventDate
        ? subtractDays(eventRow.eventDate, optionsSelectionDeadlineDays)
        : null,
    history: historyRows.map(eventHistoryResource),
    reschedules: rescheduleRows.map(eventRescheduleResource),
  };
};
export type EventDetailResource = ReturnType<typeof buildEventDetail>;
