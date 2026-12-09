'use client';
import { useCallback } from 'react';
import { formatBillingPeriod, type BillingPeriod } from '@repo/schemas';
import { useLocaleStore } from '@/lib/stores/locale.store';

/** Formats a line's billing period in the active language. */
export function usePeriodLabel() {
  const locale = useLocaleStore((s) => s.locale);
  return useCallback(
    (period: BillingPeriod, start: string) => formatBillingPeriod(period, start, locale),
    [locale],
  );
}
