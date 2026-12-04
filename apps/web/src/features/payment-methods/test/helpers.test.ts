import { describe, expect, it } from 'vitest';
import { PAYMENT_METHOD_FIELDS, PAYMENT_METHOD_TYPES } from '@repo/schemas';
import es from '@/locales/es/paymentMethods.json';
import en from '@/locales/en/paymentMethods.json';
import { mainDetail, moveId, toPaymentMethodFormValues, toPaymentMethodInput } from '../helpers';

describe('mainDetail', () => {
  it('shows the data that identifies each type', () => {
    expect(mainDetail({ type: 'bank', details: { bankName: 'BCP', accountNumber: '123' } })).toBe(
      '123',
    );
    expect(mainDetail({ type: 'wallet', details: { service: 'Zelle', contact: 'a@b.c' } })).toBe(
      'a@b.c',
    );
    expect(mainDetail({ type: 'card', details: { paymentLink: 'https://x.test' } })).toBe(
      'https://x.test',
    );
    expect(mainDetail({ type: 'check', details: { payableTo: 'ACME' } })).toBe('ACME');
  });

  it('is empty for cash and for a card without a link', () => {
    expect(mainDetail({ type: 'cash', details: {} })).toBe('');
    expect(mainDetail({ type: 'card', details: {} })).toBe('');
  });
});

describe('moveId', () => {
  it('swaps an id with its neighbour', () => {
    expect(moveId(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveId(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
  });

  it('leaves the ends and unknown ids as they are', () => {
    expect(moveId(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
    expect(moveId(['a', 'b'], 'b', 1)).toEqual(['a', 'b']);
    expect(moveId(['a', 'b'], 'z', 1)).toEqual(['a', 'b']);
  });
});

describe('form values', () => {
  it('starts a new method as a bank account', () => {
    expect(toPaymentMethodFormValues()).toEqual({
      type: 'bank',
      details: {},
    });
  });

  it('saves a type without fields, whose form submits no details', () => {
    const values = { type: 'cash', name: 'Efectivo' } as const;
    expect(toPaymentMethodInput(values)).toMatchObject({ type: 'cash', details: {} });
  });

  it('sends only the fields of the chosen type', () => {
    expect(
      toPaymentMethodInput({
        type: 'check',
        name: ' Cheque ',
        details: { payableTo: 'ACME', bankName: 'left over' },
        notes: '',
      }),
    ).toEqual({
      type: 'check',
      name: 'Cheque',
      details: { payableTo: 'ACME' },
    });
  });
});

describe('translations', () => {
  const keys = (value: object, prefix = ''): string[] =>
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'object' ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`],
    );

  it('has the same keys in es and en', () => {
    expect(keys(en).sort()).toEqual(keys(es).sort());
  });

  it('names every type and field', () => {
    for (const type of PAYMENT_METHOD_TYPES) {
      expect(es.types).toHaveProperty(type);
      for (const { key } of PAYMENT_METHOD_FIELDS[type]) expect(es.fields).toHaveProperty(key);
    }
  });
});
