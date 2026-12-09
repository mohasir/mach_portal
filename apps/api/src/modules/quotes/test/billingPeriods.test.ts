import { describe, expect, it } from 'vitest';
import {
  biweeklyStart,
  describeWithPeriod,
  formatBillingPeriod,
  isPeriodStart,
  periodStartContaining,
} from '@repo/schemas';

describe('periodStartContaining', () => {
  it.each([
    ['week', '2027-03-03', '2027-03-01'],
    ['week', '2026-12-31', '2026-12-28'],
    ['biweekly', '2027-03-20', '2027-03-16'],
    ['biweekly', '2027-03-15', '2027-03-01'],
    ['month', '2027-03-20', '2027-03-01'],
    ['quarter', '2027-05-20', '2027-04-01'],
    ['year', '2027-05-20', '2027-01-01'],
  ] as const)('%s containing %s starts on %s', (period, date, expected) => {
    expect(periodStartContaining(period, date)).toBe(expected);
  });
});

describe('biweeklyStart', () => {
  it('picks the 1st or the 16th of the month', () => {
    expect(biweeklyStart('2027-03', 1)).toBe('2027-03-01');
    expect(biweeklyStart('2027-03', 2)).toBe('2027-03-16');
  });
});

describe('isPeriodStart', () => {
  it.each([
    ['month', '2027-03-01', true],
    ['month', '2027-03-02', false],
    ['week', '2027-03-01', true],
    ['week', '2027-03-02', false],
    ['biweekly', '2027-03-16', true],
    ['biweekly', '2027-03-15', false],
    ['biweekly', '2028-02-16', true],
    ['quarter', '2027-02-01', false],
    ['quarter', '2027-07-01', true],
    ['year', '2027-01-01', true],
    ['month', '2027-02-30', false],
    ['month', 'no-es-fecha', false],
  ] as const)('%s at %s is %s', (period, date, expected) => {
    expect(isPeriodStart(period, date)).toBe(expected);
  });
});

describe('formatBillingPeriod', () => {
  it.each([
    ['month', '2027-03-01', 'es', 'Marzo 2027'],
    ['month', '2027-03-01', 'en', 'March 2027'],
    ['biweekly', '2027-03-01', 'es', '1.ª quincena de marzo 2027'],
    ['biweekly', '2027-03-16', 'es', '2.ª quincena de marzo 2027'],
    ['biweekly', '2027-03-01', 'en', '1st half of March 2027'],
    ['biweekly', '2027-03-16', 'en', '2nd half of March 2027'],
    ['quarter', '2027-01-01', 'es', 'T1 2027'],
    ['quarter', '2027-01-01', 'en', 'Q1 2027'],
    ['year', '2027-01-01', 'es', '2027'],
    ['year', '2027-01-01', 'en', '2027'],
    ['week', '2027-03-01', 'es', 'Semana del 1 de marzo de 2027'],
    ['week', '2027-03-01', 'en', 'Week of March 1, 2027'],
  ] as const)('%s %s in %s reads %s', (period, start, locale, expected) => {
    expect(formatBillingPeriod(period, start, locale)).toBe(expected);
  });
});

describe('describeWithPeriod', () => {
  it('appends the period to the name', () => {
    expect(describeWithPeriod('Redes sociales', { type: 'month', start: '2027-03-01' }, 'es')).toBe(
      'Redes sociales (Marzo 2027)',
    );
  });

  it('leaves the name alone without a period', () => {
    expect(describeWithPeriod('Redes sociales', null, 'es')).toBe('Redes sociales');
  });
});
