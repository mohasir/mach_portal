import { createQuoteSchema, updateQuoteSchema, type DiscountType } from '@repo/schemas';
import { describe, expect, it } from 'vitest';

const input = (discountType: DiscountType, discountValue: number) => ({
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
