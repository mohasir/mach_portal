import { normalizeEventTime } from '@repo/schemas';
import { isPastDate } from '@/lib/date';
import type { Event, EventDetail } from './types';

/** Display-only status: a past-due event is still `upcoming` for every business rule. */
export type EventDisplayStatus = Event['status'] | 'pastDue';

export const EVENT_STATUS_COLORS: Record<EventDisplayStatus, string> = {
  upcoming: 'blue',
  pastDue: 'orange',
  completed: 'green',
  cancelled: 'red',
};

/** Not marked as completed although the event date already went by. */
export const isEventPastDue = (event: Pick<Event, 'status' | 'eventDate'>) =>
  event.status === 'upcoming' && isPastDate(event.eventDate);

export const getEventDisplayStatus = (
  event: Pick<Event, 'status' | 'eventDate'>,
): EventDisplayStatus => (isEventPastDue(event) ? 'pastDue' : event.status);

// Tailwind bg classes for the EventCard's left accent bar: a different color system from the AntD
// preset names of PAYMENT_STATUS_COLORS, used for the Tag.
export const PAYMENT_STATUS_BAR_CLASSES: Record<
  NonNullable<EventDetail['paymentStatus']>,
  string
> = {
  pending: 'bg-red-500',
  partial: 'bg-yellow-400',
  paid: 'bg-green-600',
};

type Schedule = { eventDate: string | null; eventTime: string | null };

// Mirrors the API's SAME_SCHEDULE rule, so the form can block a save the server would reject.
export const isSameSchedule = (
  current: Schedule,
  next: { eventDate?: string; eventTime?: string },
) =>
  !!next.eventDate &&
  next.eventDate === current.eventDate &&
  normalizeEventTime(next.eventTime) === normalizeEventTime(current.eventTime);
