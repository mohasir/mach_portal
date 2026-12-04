import { describe, expect, it } from 'vitest';
import {
  createPaymentMethodSchema,
  reorderPaymentMethodsSchema,
  updatePaymentMethodSchema,
} from '@repo/schemas';

const bank = {
  type: 'bank',
  name: 'BCP soles',
  details: { bankName: 'BCP', holder: 'ACME SAC', accountNumber: '123-456' },
};

describe('payment method schemas', () => {
  it('rejects a bank method without account number', () => {
    const result = createPaymentMethodSchema.safeParse({
      ...bank,
      details: { bankName: 'BCP', holder: 'ACME SAC', accountNumber: '  ' },
    });
    expect(result.error?.issues[0]).toMatchObject({
      path: ['details', 'accountNumber'],
      message: 'paymentMethods.validation.fieldRequired',
    });
  });

  it('trims values and drops the blank optional ones', () => {
    const parsed = createPaymentMethodSchema.parse({
      ...bank,
      name: '  BCP soles ',
      details: { ...bank.details, holder: ' ACME SAC ', currency: '   ' },
      notes: ' ',
    });
    expect(parsed).toEqual(bank);
  });

  it('accepts cash with empty details', () => {
    expect(
      createPaymentMethodSchema.parse({ type: 'cash', name: 'Efectivo', details: {} }),
    ).toEqual({ type: 'cash', name: 'Efectivo', details: {} });
  });

  it('strips fields of another type', () => {
    const parsed = createPaymentMethodSchema.parse({
      type: 'cash',
      name: 'Efectivo',
      details: { bankName: 'x' },
    });
    expect(parsed.details).toEqual({});
  });

  it('rejects a name over 60 and a field over 120', () => {
    expect(createPaymentMethodSchema.safeParse({ ...bank, name: 'x'.repeat(61) }).success).toBe(
      false,
    );
    expect(
      createPaymentMethodSchema.safeParse({
        ...bank,
        details: { ...bank.details, holder: 'x'.repeat(121) },
      }).success,
    ).toBe(false);
    expect(createPaymentMethodSchema.safeParse({ ...bank, notes: 'x'.repeat(301) }).success).toBe(
      false,
    );
  });

  it('requires a name', () => {
    expect(
      createPaymentMethodSchema.safeParse({ ...bank, name: ' ' }).error?.issues[0]?.message,
    ).toBe('paymentMethods.validation.nameRequired');
  });

  it('validates an update by its type too', () => {
    expect(
      updatePaymentMethodSchema.safeParse({ type: 'check', name: 'Cheque', details: {} }).success,
    ).toBe(false);
  });

  it('reorders between 1 and 100 ids', () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(reorderPaymentMethodsSchema.safeParse({ ids: [id] }).success).toBe(true);
    expect(reorderPaymentMethodsSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(reorderPaymentMethodsSchema.safeParse({ ids: Array(101).fill(id) }).success).toBe(false);
  });
});
