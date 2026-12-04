import dayjs, { type Dayjs } from 'dayjs';
import { formatMonthShort } from '@/lib/date';
import type { Locale } from '@/lib/i18n/config';
import type { YearRange } from './types';

export const yearOptions = ({ from, to }: YearRange) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ value: to - i, label: String(to - i) }));

export const monthOptions = (locale: Locale) =>
  Array.from({ length: 12 }, (_, month) => ({
    value: month,
    // Day 1 so that no month overflows into the next one.
    label: formatMonthShort(dayjs().date(1).month(month).toDate(), locale),
  }));

export const canConfirmDay = (draft: Dayjs, panel: Dayjs, jumpsYears: boolean) =>
  !jumpsYears || draft.isSame(panel, 'month');
