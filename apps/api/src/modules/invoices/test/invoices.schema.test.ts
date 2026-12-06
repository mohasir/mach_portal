import { describe, expect, it } from 'vitest';
import {
  createAndInvoiceSchema,
  invoiceSettlementSchema,
  updateInvoiceSettingsSchema,
  voidInvoiceSchema,
} from '@repo/schemas';

const id = '7b8f3c9e-52a4-4d1c-9a62-0f6a1d3e4b5c';

describe('invoice contracts', () => {
  it('accepts the three settlement modes only', () => {
    for (const mode of ['never', 'ask', 'always'])
      expect(invoiceSettlementSchema.safeParse(mode).success).toBe(true);
    expect(invoiceSettlementSchema.safeParse('sometimes').success).toBe(false);
  });

  it('requires a reason to void and caps it', () => {
    expect(voidInvoiceSchema.safeParse({ id, reason: '' }).success).toBe(false);
    expect(voidInvoiceSchema.safeParse({ id, reason: '   ' }).success).toBe(false);
    expect(voidInvoiceSchema.safeParse({ id, reason: 'x'.repeat(501) }).success).toBe(false);
    expect(voidInvoiceSchema.safeParse({ id, reason: 'Wrong client' }).success).toBe(true);
  });

  it('limits the prefix to 1-10 letters or digits', () => {
    const parse = (prefix: string) =>
      updateInvoiceSettingsSchema.safeParse({ prefix, settlement: 'ask' }).success;
    expect(parse('INV')).toBe(true);
    expect(parse('')).toBe(false);
    expect(parse('IN V')).toBe(false);
    expect(parse('INV-')).toBe(false);
    expect(parse('A'.repeat(11))).toBe(false);
  });

  it('requires collect and a payment method to create and invoice', () => {
    const base = { data: {}, paymentMethodId: id };
    expect(createAndInvoiceSchema.safeParse(base).success).toBe(false);
    expect(createAndInvoiceSchema.safeParse({ ...base, collect: true }).success).toBe(false);
  });
});
