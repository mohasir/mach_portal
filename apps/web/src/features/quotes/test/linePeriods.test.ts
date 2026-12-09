import { describe, expect, it } from 'vitest';
import { toBuilderState, toQuoteLineInputs } from '../helpers';
import { newLinePeriod } from '../lineHelpers';
import type { QuoteDetail } from '../types';

describe('newLinePeriod', () => {
  it('starts a recurring product on the period containing today', () => {
    expect(newLinePeriod({ billingPeriod: 'month' }, true, '2027-03-20')).toEqual({
      periodType: 'month',
      periodStart: '2027-03-01',
    });
  });

  it('adds nothing when the add-on is off or the product is one-off', () => {
    expect(newLinePeriod({ billingPeriod: 'month' }, false, '2027-03-20')).toEqual({});
    expect(newLinePeriod({ billingPeriod: null }, true, '2027-03-20')).toEqual({});
  });
});

describe('toQuoteLineInputs periods', () => {
  it('sends periodStart only when the line has one and never periodType', () => {
    const [recurring, oneOff] = toQuoteLineInputs([
      {
        key: 'a',
        productId: 'p1',
        quantity: 1,
        subtotal: 100,
        selections: {},
        periodType: 'month',
        periodStart: '2027-03-01',
      },
      { key: 'b', productId: 'p2', quantity: 1, subtotal: 50, selections: {} },
    ]);
    expect(recurring!.periodStart).toBe('2027-03-01');
    expect('periodType' in recurring!).toBe(false);
    expect('periodStart' in oneOff!).toBe(false);
  });
});

describe('toBuilderState periods', () => {
  it('copies the period of saved lines', () => {
    const detail = {
      lines: [
        {
          id: 'l1',
          productId: 'p1',
          quantity: 1,
          subtotal: 100,
          periodType: 'quarter',
          periodStart: '2027-01-01',
          selections: [],
        },
      ],
      charges: [],
    } as unknown as QuoteDetail;
    const [line] = toBuilderState(detail).lines;
    expect(line!.periodType).toBe('quarter');
    expect(line!.periodStart).toBe('2027-01-01');
  });
});
