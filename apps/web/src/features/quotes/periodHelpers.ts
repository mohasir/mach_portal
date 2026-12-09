import { biweeklyStart, periodStartContaining, type BillingPeriod } from '@repo/schemas';

/** Turns what the period selector picked (any day, plus the half for biweekly) into a valid start. */
export function pickedPeriodStart(period: BillingPeriod, picked: string, half: 1 | 2 = 1): string {
  if (period === 'biweekly') return biweeklyStart(picked.slice(0, 7), half);
  return periodStartContaining(period, picked);
}
