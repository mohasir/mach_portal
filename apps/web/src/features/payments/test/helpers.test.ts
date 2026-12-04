import { describe, expect, it } from 'vitest';
import { PAYMENT_METHOD_TYPES } from '@repo/schemas';
import es from '@/locales/es/payments.json';
import en from '@/locales/en/payments.json';
import { fromMethodChipValue, toMethodChipValue } from '../helpers';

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
