import { computeQuoteTotals, createQuoteSchema, updateQuoteSchema } from '@repo/schemas';
import { describe, expect, it } from 'vitest';

const totals = (discountType: 'fixed' | 'percent', discountValue: number) =>
  computeQuoteTotals({
    lines: [{ subtotal: 100000 }],
    discountType,
    discountValue,
    longDistanceAmount: 5000,
    taxRate: 0.1,
    cardSurchargeRate: 0,
    depositRate: 0.5,
  });

describe('computeQuoteTotals discount bounds', () => {
  it.each([
    ['fixed', 120000],
    ['percent', 1.5],
  ] as const)('caps a %s discount at the subtotal', (type, value) => {
    expect(totals(type, value)).toMatchObject({
      discountAmount: 100000,
      taxAmount: 500,
      total: 5500,
    });
  });

  it('never turns a negative discount into a charge', () => {
    expect(totals('fixed', -100)).toMatchObject({ discountAmount: 0 });
  });
});

const input = (discountType: 'fixed' | 'percent', discountValue: number) => ({
  clientId: '6f1c2b1e-8f0a-4c7e-9a3d-2b6f0d9c1a11',
  isDraft: true,
  discountType,
  discountValue,
});

describe.each([
  ['createQuoteSchema', createQuoteSchema],
  ['updateQuoteSchema', updateQuoteSchema],
])('%s discount value', (_, schema) => {
  it('rejects a percent discount above 100%', () => {
    const result = schema.safeParse(input('percent', 1.01));
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ['discountValue'],
        message: 'quotes:validation.discountPercentTooHigh',
      }),
    ]);
  });

  it('accepts a 100% discount', () => {
    expect(schema.safeParse(input('percent', 1)).success).toBe(true);
  });

  it('does not limit a fixed discount, which is expressed in cents', () => {
    expect(schema.safeParse(input('fixed', 120000)).success).toBe(true);
  });
});
