import type { RouterOutputs } from '@/lib/trpc/types';

export type Event = RouterOutputs['events']['list']['items'][number];
export type EventDetail = RouterOutputs['events']['getById'];
export type EventCalendarItem = RouterOutputs['events']['calendar'][number];

/** An event detail whose payments the caller may see. */
export type EventDetailWithPayments = EventDetail & {
  payments: NonNullable<EventDetail['payments']>;
};
