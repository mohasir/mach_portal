import { computeQuoteTotals, type QuoteTotalsCharge, type QuoteTotalsInput } from '@repo/schemas';
import { describe, expect, it } from 'vitest';
import type { ProductWithGroups } from '../../products/products.resource';
import { buildQuotePdfPayload } from '../quotes.pdf';
import type { QuoteChargeDetail, QuoteDetailRow, QuoteLineDetail } from '../quotes.resource';

const option = (id: string, name: string, isActive = true) => ({
  id,
  optionGroupId: 'g',
  name,
  description: null as string | null,
  isActive,
  sortOrder: 0,
});

const group = (
  id: string,
  label: string,
  options: ReturnType<typeof option>[],
  isActive = true,
) => ({
  id,
  productId: 'p1',
  label,
  selectionType: 'select' as const,
  maxSelect: null,
  isActive,
  sortOrder: 0,
  options,
});

const product = (
  optionGroups: ProductWithGroups['optionGroups'],
  isActive = true,
): ProductWithGroups => ({
  id: 'p1',
  name: 'Taco Bar',
  shortDescription: null,
  longDescription: null,
  isPremium: false,
  isActive,
  sortOrder: 0,
  price: null,
  uomId: 'u1',
  unit: { id: 'u1', name: 'Persona', pluralName: 'Personas', code: 'pers', dimension: 'quantity' },
  categoryId: null,
  category: null,
  sku: null,
  minQuantity: 1,
  taxRate: 0,
  taxExempt: false,
  images: [],
  quotable: false,
  priceTiers: [],
  optionGroups,
});

const quoteRow = {
  number: 'Q-1',
  clientName: 'Client',
  taxAmount: 0,
  depositAmount: 0,
} as unknown as QuoteDetailRow;

const lines = [{ productId: 'p1', quantity: 20, subtotal: 100000 }] as unknown as QuoteLineDetail[];

const detailsOf = (catalog: ProductWithGroups[]) =>
  buildQuotePdfPayload(quoteRow, lines, [], catalog, undefined).items[0]?.details;

describe('buildQuotePdfPayload menu', () => {
  it('omits inactive options from a group', () => {
    const details = detailsOf([
      product([group('g1', 'Proteins', [option('o1', 'Chicken'), option('o2', 'Beef', false)])]),
    ]);
    expect(details).toEqual([expect.objectContaining({ options: ['Chicken'] })]);
  });

  it('omits an inactive group together with its options', () => {
    const details = detailsOf([
      product([
        group('g1', 'Proteins', [option('o1', 'Chicken')]),
        group('g2', 'Sides', [option('o2', 'Rice')], false),
      ]),
    ]);
    expect(details).toHaveLength(1);
    expect(details?.[0]?.title).toBe('Proteins');
  });

  it('still lists an inactive product so existing quotes keep their line', () => {
    const items = buildQuotePdfPayload(
      quoteRow,
      lines,
      [],
      [product([group('g1', 'Proteins', [option('o1', 'Chicken')])], false)],
      undefined,
    ).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.details).toEqual([expect.objectContaining({ options: ['Chicken'] })]);
  });

  it('picks no icon from the product or group name', () => {
    const details = detailsOf([
      product([
        group('g1', 'Fresh Fruits', [option('o1', 'Mango')]),
        group('g2', 'Warm Cheese Sauce', [option('o2', 'Cheddar')]),
      ]),
    ]);
    expect(details).toEqual([
      { title: 'Fresh Fruits', options: ['Mango'] },
      { title: 'Warm Cheese Sauce', options: ['Cheddar'] },
    ]);
  });

  it('lays out a group the same way whatever the product and group are called', () => {
    const cocktail = { ...option('o1', 'Paloma'), description: 'Tequila • Grapefruit' };
    const details = detailsOf([
      { ...product([group('g1', 'Signature Cocktails', [cocktail])]), name: 'Craft Bar' },
    ]);
    expect(details).toEqual([{ title: 'Signature Cocktails', options: ['Paloma'] }]);
  });
});

describe('buildQuotePdfPayload fees', () => {
  it('lists one tax per rate from the lines and skips untaxed rates', () => {
    const taxed = [
      { productId: 'p1', quantity: 1, subtotal: 10000, taxRate: 0.08875, taxAmount: 888 },
      { productId: 'p1', quantity: 1, subtotal: 5000, taxRate: 0, taxAmount: 0 },
      { productId: 'p1', quantity: 1, subtotal: 2000, taxRate: 0.08875, taxAmount: 177 },
      { productId: 'p1', quantity: 1, subtotal: 1000, taxRate: 0.16, taxAmount: 160 },
    ] as unknown as QuoteLineDetail[];
    const { fees } = buildQuotePdfPayload(
      { ...quoteRow, taxAmount: 1225 } as QuoteDetailRow,
      taxed,
      [],
      [product([])],
      undefined,
    );
    expect(fees).toEqual([
      { description: 'Tax (8.88%)', amount: 10.65 },
      { description: 'Tax (16%)', amount: 1.6 },
    ]);
  });

  it('still lists the stored tax of a quote whose lines carry none of it', () => {
    const { fees } = buildQuotePdfPayload(
      { ...quoteRow, taxAmount: 900 } as QuoteDetailRow,
      [],
      [],
      [product([])],
      undefined,
    );
    expect(fees).toEqual([{ description: 'Tax', amount: 9 }]);
  });

  it('lists every applied charge after the tax, with its rate when it is a percent', () => {
    const charges = [
      { name: 'Flete', kind: 'fixed', value: 2500, amount: 2500 },
      { name: 'Recargo por tarjeta', kind: 'percent', value: 0.045, amount: 495 },
      { name: 'Sin monto', kind: 'fixed', value: 0, amount: 0 },
    ] as unknown as QuoteChargeDetail[];
    const { fees } = buildQuotePdfPayload(
      { ...quoteRow, taxAmount: 1000 } as QuoteDetailRow,
      [
        { productId: 'p1', quantity: 1, subtotal: 10000, taxRate: 0.1, taxAmount: 1000 },
      ] as unknown as QuoteLineDetail[],
      charges,
      [product([])],
      undefined,
    );
    expect(fees).toEqual([
      { description: 'Tax (10%)', amount: 10 },
      { description: 'Flete', amount: 25 },
      { description: 'Recargo por tarjeta (4.5%)', amount: 4.95 },
    ]);
  });
});

type DiscountCase = Pick<QuoteTotalsInput, 'discountType' | 'discountValue'>;

interface PricingCase {
  lines: QuoteTotalsInput['lines'];
  charges?: QuoteTotalsCharge[];
}

const priced = ({ lines: totalsLines, charges = [] }: PricingCase, discount: DiscountCase) => {
  const totals = computeQuoteTotals({
    ...discount,
    lines: totalsLines,
    charges,
    depositRate: 0.5,
  });
  const savedLines = totalsLines.map((line, i) => ({
    ...line,
    productId: 'p1',
    quantity: 1,
    taxAmount: totals.lines[i]!.taxAmount,
  })) as unknown as QuoteLineDetail[];
  const savedCharges = charges.map((charge, i) => ({
    ...charge,
    name: `Charge ${i + 1}`,
    amount: totals.charges[i]!.amount,
  })) as unknown as QuoteChargeDetail[];
  const row = { ...quoteRow, ...totals } as unknown as QuoteDetailRow;
  return {
    totals,
    payload: buildQuotePdfPayload(row, savedLines, savedCharges, [product([])], undefined),
  };
};

const toCents = (amount: number) => Math.round(amount * 100);

const printedTotalCents = ({ items, fees = [] }: ReturnType<typeof buildQuotePdfPayload>) =>
  [...items.map((i) => i.total), ...fees.map((f) => f.amount)].reduce(
    (sum, amount) => sum + toCents(amount),
    0,
  );

describe('buildQuotePdfPayload discount', () => {
  const untaxed = [{ subtotal: 100000, taxRate: 0 }];
  const taxed = [{ subtotal: 100000, taxRate: 0.0825 }];
  const mixed = [
    { subtotal: 60000, taxRate: 0.0825 },
    { subtotal: 40000, taxRate: 0 },
  ];
  const charges: QuoteTotalsCharge[] = [
    { kind: 'fixed', value: 5000 },
    { kind: 'percent', value: 0.03 },
  ];
  const discounts: [string, DiscountCase][] = [
    ['no discount', {}],
    ['a fixed discount', { discountType: 'fixed', discountValue: 10000 }],
    ['a percent discount', { discountType: 'percent', discountValue: 0.15 }],
    ['a 100% discount', { discountType: 'percent', discountValue: 1 }],
    ['a fixed discount above the subtotal', { discountType: 'fixed', discountValue: 120000 }],
  ];
  const pricings: [string, PricingCase][] = [
    ['no extras', { lines: untaxed }],
    ['tax', { lines: taxed }],
    ['charges', { lines: untaxed, charges }],
    ['tax and charges', { lines: taxed, charges }],
    ['mixed rates, an exempt line and charges', { lines: mixed, charges }],
  ];

  describe.each(pricings)('with %s', (_, pricing) => {
    it.each(discounts)('adds up to the quote total with %s', (_name, discount) => {
      const { totals, payload } = priced(pricing, discount);
      expect(printedTotalCents(payload)).toBe(totals.total);
    });
  });

  it('lists the discount as a negative fee ahead of the other fees', () => {
    const { payload } = priced(
      { lines: mixed, charges },
      { discountType: 'fixed', discountValue: 10000 },
    );
    expect(payload.fees).toEqual([
      { description: 'Discount', amount: -100 },
      { description: 'Tax (8.25%)', amount: 44.55 },
      { description: 'Charge 1', amount: 50 },
      { description: 'Charge 2 (3%)', amount: 28.34 },
    ]);
  });

  it('omits the discount fee when there is no discount', () => {
    expect(priced({ lines: untaxed }, {}).payload.fees).toBeUndefined();
  });
});

describe('buildQuotePdfPayload event location', () => {
  const locationOf = (place: Partial<QuoteDetailRow>) =>
    buildQuotePdfPayload({ ...quoteRow, ...place } as QuoteDetailRow, lines, [], [], undefined)
      .event?.location;

  it('combines the address, the locality and the region name from the dataset', () => {
    expect(
      locationOf({ country: 'US', region: 'NY', locality: 'Albany', address: '1 State St' }),
    ).toBe('1 State St, Albany, New York');
    expect(locationOf({ country: 'NI', region: 'RACCN', locality: null, address: null })).toBe(
      'Región Autónoma de la Costa Caribe Norte',
    );
  });

  it('falls back to the region code outside the dataset and skips missing parts', () => {
    expect(locationOf({ country: 'US', region: 'ZZ', locality: 'Bronx', address: null })).toBe(
      'Bronx, ZZ',
    );
    expect(locationOf({ country: null, region: null, locality: null, address: '9 Elm St' })).toBe(
      '9 Elm St',
    );
    expect(
      locationOf({ country: null, region: null, locality: null, address: null }),
    ).toBeUndefined();
  });
});
