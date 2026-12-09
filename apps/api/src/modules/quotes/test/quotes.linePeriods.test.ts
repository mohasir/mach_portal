import { describe, expect, it } from 'vitest';
import type { BillingPeriod, QuoteLineInput } from '@repo/schemas';
import { resolveLinePeriods } from '../quotes.validation';

const line = (over: Partial<QuoteLineInput> = {}): QuoteLineInput => ({
  productId: 'p1',
  quantity: 1,
  subtotal: 100,
  selections: [],
  ...over,
});
const periods = (entries: [string, BillingPeriod | null][]) => new Map(entries);

describe('resolveLinePeriods', () => {
  it('gives a new recurring line the periodicity of its product', () => {
    expect(
      resolveLinePeriods(
        [line({ periodStart: '2027-03-01' })],
        [undefined],
        periods([['p1', 'month']]),
        true,
      ),
    ).toEqual({ ok: true, periods: [{ periodType: 'month', periodStart: '2027-03-01' }] });
  });

  it('requires a start for a new recurring line', () => {
    expect(resolveLinePeriods([line()], [undefined], periods([['p1', 'month']]), true)).toEqual({
      ok: false,
      code: 'required',
    });
  });

  it.each([['2027-03-02'], ['2027-02-30'], ['not-a-date']])(
    'rejects %s as the start of a monthly line',
    (periodStart) => {
      expect(
        resolveLinePeriods([line({ periodStart })], [undefined], periods([['p1', 'month']]), true),
      ).toEqual({ ok: false, code: 'invalid' });
    },
  );

  it('accepts the second half of February in a leap year', () => {
    expect(
      resolveLinePeriods(
        [line({ periodStart: '2028-02-16' })],
        [undefined],
        periods([['p1', 'biweekly']]),
        true,
      ),
    ).toEqual({ ok: true, periods: [{ periodType: 'biweekly', periodStart: '2028-02-16' }] });
  });

  it('rejects a period on a one-off product and leaves its line without one', () => {
    expect(
      resolveLinePeriods(
        [line({ periodStart: '2027-03-01' })],
        [undefined],
        periods([['p1', null]]),
        true,
      ),
    ).toEqual({ ok: false, code: 'invalid' });
    expect(resolveLinePeriods([line()], [undefined], periods([['p1', null]]), true)).toEqual({
      ok: true,
      periods: [{ periodType: null, periodStart: null }],
    });
  });

  it('rejects a period on a new line with the add-on off', () => {
    expect(
      resolveLinePeriods(
        [line({ periodStart: '2027-03-01' })],
        [undefined],
        periods([['p1', 'month']]),
        false,
      ),
    ).toEqual({ ok: false, code: 'invalid' });
    expect(resolveLinePeriods([line()], [undefined], periods([['p1', 'month']]), false)).toEqual({
      ok: true,
      periods: [{ periodType: null, periodStart: null }],
    });
  });

  it('keeps the stored period of a resent line whatever the product or the add-on say', () => {
    const kept = { periodType: 'month', periodStart: '2027-03-01' };
    expect(
      resolveLinePeriods(
        [line({ periodStart: '2027-03-01' })],
        [kept],
        periods([['p1', null]]),
        false,
      ),
    ).toEqual({ ok: true, periods: [{ periodType: 'month', periodStart: '2027-03-01' }] });
  });
});
