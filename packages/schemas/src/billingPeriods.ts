import { z } from 'zod';

export const BILLING_PERIODS = ['week', 'biweekly', 'month', 'quarter', 'year'] as const;
export const billingPeriodSchema = z.enum(BILLING_PERIODS);
export type BillingPeriod = z.infer<typeof billingPeriodSchema>;

export type PeriodLocale = 'es' | 'en';

const MONTHS: Record<PeriodLocale, readonly string[]> = {
  es: [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};

interface Ymd {
  year: number;
  month: number;
  day: number;
}

const pad = (value: number, size = 2) => String(value).padStart(size, '0');
const format = ({ year, month, day }: Ymd) => `${pad(year, 4)}-${pad(month)}-${pad(day)}`;

// Dates are plain calendar days, so everything runs in UTC to keep the machine's zone out of it.
function parse(date: string): Ymd | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(year, month - 1, day));
  const valid =
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day;
  return valid ? { year, month, day } : null;
}

function mondayOf({ year, month, day }: Ymd): Ymd {
  const date = new Date(Date.UTC(year, month - 1, day));
  const sinceMonday = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - sinceMonday);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** The first day of the period of `period` that contains `date` (both `YYYY-MM-DD`). */
export function periodStartContaining(period: BillingPeriod, date: string): string {
  const ymd = parse(date);
  if (!ymd) throw new Error(`Invalid date: ${date}`);
  switch (period) {
    case 'week':
      return format(mondayOf(ymd));
    case 'biweekly':
      return format({ ...ymd, day: ymd.day <= 15 ? 1 : 16 });
    case 'month':
      return format({ ...ymd, day: 1 });
    case 'quarter':
      return format({ year: ymd.year, month: Math.floor((ymd.month - 1) / 3) * 3 + 1, day: 1 });
    case 'year':
      return format({ year: ymd.year, month: 1, day: 1 });
  }
}

/** First or second half of a month; `month` is `YYYY-MM`. */
export function biweeklyStart(month: string, half: 1 | 2): string {
  return `${month}-${half === 1 ? '01' : '16'}`;
}

export function isPeriodStart(period: BillingPeriod, date: string): boolean {
  return parse(date) !== null && periodStartContaining(period, date) === date;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function formatBillingPeriod(
  period: BillingPeriod,
  start: string,
  locale: PeriodLocale,
): string {
  const ymd = parse(start);
  if (!ymd) throw new Error(`Invalid date: ${start}`);
  const month = MONTHS[locale][ymd.month - 1]!;
  switch (period) {
    case 'month':
      return `${capitalize(month)} ${ymd.year}`;
    case 'biweekly': {
      const half = ymd.day <= 15 ? 1 : 2;
      return locale === 'es'
        ? `${half}.ª quincena de ${month} ${ymd.year}`
        : `${half === 1 ? '1st' : '2nd'} half of ${month} ${ymd.year}`;
    }
    case 'quarter': {
      const quarter = Math.floor((ymd.month - 1) / 3) + 1;
      return `${locale === 'es' ? 'T' : 'Q'}${quarter} ${ymd.year}`;
    }
    case 'year':
      return String(ymd.year);
    case 'week':
      return locale === 'es'
        ? `Semana del ${ymd.day} de ${month} de ${ymd.year}`
        : `Week of ${month} ${ymd.day}, ${ymd.year}`;
  }
}

export function describeWithPeriod(
  name: string,
  period: { type: BillingPeriod; start: string } | null,
  locale: PeriodLocale,
): string {
  return period ? `${name} (${formatBillingPeriod(period.type, period.start, locale)})` : name;
}
