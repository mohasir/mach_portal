import { describe, expect, it } from 'vitest';
import { PAYMENT_METHOD_TYPES, QUOTE_STAGE } from '@repo/schemas';
import es from '@/locales/es/payments.json';
import en from '@/locales/en/payments.json';
import {
  canRegisterPayment,
  fromMethodChipValue,
  showsQuotePayments,
  toMethodChipValue,
} from '../helpers';

const ID = '3b241101-e2bb-4255-8caf-4136c566a962';

describe('method filter chip', () => {
  it('splits the ticked options into catalog methods and types', () => {
    expect(fromMethodChipValue([ID, 'type:cash', 'type:bank'])).toEqual({
      methodIds: [ID],
      methodTypes: ['cash', 'bank'],
    });
  });

  it('leaves out an empty side, so it does not filter', () => {
    expect(fromMethodChipValue([])).toEqual({ methodIds: undefined, methodTypes: undefined });
    expect(fromMethodChipValue([ID])).toEqual({ methodIds: [ID], methodTypes: undefined });
  });

  it('restores the ticked options from the filters', () => {
    expect(toMethodChipValue({ methodIds: [ID], methodTypes: ['cash'] })).toEqual([
      ID,
      'type:cash',
    ]);
    expect(toMethodChipValue({})).toEqual([]);
  });

  it('names every type in both languages', () => {
    for (const type of PAYMENT_METHOD_TYPES) {
      expect(es.filters.methodType[type], type).toBeTruthy();
      expect(en.filters.methodType[type], type).toBeTruthy();
    }
  });
});

describe('payments section of a quote', () => {
  it.each([
    [QUOTE_STAGE.PENDING, false],
    [QUOTE_STAGE.QUOTED, false],
    [QUOTE_STAGE.CONFIRMED, true],
    [QUOTE_STAGE.CANCELLED, false],
  ])('shows in stage %s without payments: %s', (stageId, shown) => {
    expect(showsQuotePayments({ stageId, paymentCount: 0 })).toBe(shown);
  });

  it.each(Object.values(QUOTE_STAGE))(
    'always shows in stage %s once it has payments',
    (stageId) => {
      expect(showsQuotePayments({ stageId, paymentCount: 1 })).toBe(true);
    },
  );

  it('registers only on an approved, active quote with a balance', () => {
    const open = { stageId: QUOTE_STAGE.CONFIRMED, isArchived: false, balance: 100 };
    expect(canRegisterPayment(open)).toBe(true);
    expect(canRegisterPayment({ ...open, balance: 0 })).toBe(false);
    expect(canRegisterPayment({ ...open, isArchived: true })).toBe(false);
    for (const stageId of [QUOTE_STAGE.PENDING, QUOTE_STAGE.QUOTED, QUOTE_STAGE.CANCELLED]) {
      expect(canRegisterPayment({ ...open, stageId })).toBe(false);
    }
  });
});
