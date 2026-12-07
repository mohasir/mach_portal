import { computeQuoteTotals, type DiscountType } from '@repo/schemas';
import { describe, expect, it } from 'vitest';
import type { ProductWithGroups } from '../products/products.resource';
import { buildQuotePdfPayload } from './quotes.pdf';
import type { QuoteDetailRow, QuoteLineDetail } from './quotes.resource';

const option = (id: string, name: string, isActive = true) => ({
  id,
  optionGroupId: 'g',
  name,
  description: null,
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
  description: null,
  isPremium: false,
  isActive,
  sortOrder: 0,
  priceTiers: [],
  optionGroups,
});

const quoteRow = {
  number: 'Q-1',
  clientName: 'Client',
  longDistanceAmount: 0,
  taxAmount: 0,
  cardSurchargeAmount: 0,
  depositAmount: 0,
} as unknown as QuoteDetailRow;

const lines = [
  { productId: 'p1', numPersons: 20, subtotal: 100000 },
] as unknown as QuoteLineDetail[];

const detailsOf = (catalog: ProductWithGroups[]) =>
  buildQuotePdfPayload(quoteRow, lines, catalog, undefined).items[0]?.details;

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

  it('still lists an inactive station so existing quotes keep their line', () => {
    const items = buildQuotePdfPayload(
      quoteRow,
      lines,
      [product([group('g1', 'Proteins', [option('o1', 'Chicken')])], false)],
      undefined,
    ).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.details).toEqual([expect.objectContaining({ options: ['Chicken'] })]);
  });
});

interface PricingCase {
  discountType?: DiscountType;
  discountValue?: number;
  taxRate?: number;
  longDistanceAmount?: number;
  applyCardSurcharge?: boolean;
}

const priced = ({ taxRate = 0, ...input }: PricingCase) => {
  const totals = computeQuoteTotals({
    lines: [{ subtotal: 100000 }],
    cardSurchargeRate: 0.03,
    depositRate: 0.5,
    taxRate,
    ...input,
  });
  const row = { ...quoteRow, ...totals } as QuoteDetailRow;
  return { totals, payload: buildQuotePdfPayload(row, lines, [product([])], undefined) };
};

const toCents = (amount: number) => Math.round(amount * 100);

// The deposit is a reference row: it is part of the total, not an addition to it.
const printedTotalCents = ({ items, summary }: ReturnType<typeof buildQuotePdfPayload>) =>
  [
    ...items.map((i) => i.total),
    ...(summary.rows ?? [])
      .filter((row) => row.label !== 'Subtotal' && !row.label.startsWith('Deposit'))
      .map((row) => row.amount),
  ].reduce((sum, amount) => sum + toCents(amount), 0);

describe('buildQuotePdfPayload discount', () => {
  const discounts: [string, PricingCase][] = [
    ['no discount', {}],
    ['a fixed discount', { discountType: 'fixed', discountValue: 10000 }],
    ['a percent discount', { discountType: 'percent', discountValue: 0.15 }],
    ['a 100% discount', { discountType: 'percent', discountValue: 1 }],
    ['a fixed discount above the subtotal', { discountType: 'fixed', discountValue: 120000 }],
  ];
  const pricings: [string, PricingCase][] = [
    ['no extras', {}],
    ['tax', { taxRate: 0.0825 }],
    ['long distance', { longDistanceAmount: 5000 }],
    ['card surcharge', { applyCardSurcharge: true }],
    ['every extra', { taxRate: 0.0825, longDistanceAmount: 5000, applyCardSurcharge: true }],
  ];

  describe.each(pricings)('with %s', (_, pricing) => {
    it.each(discounts)('adds up to the quote total with %s', (_name, discount) => {
      const { totals, payload } = priced({ ...pricing, ...discount });
      expect(printedTotalCents(payload)).toBe(totals.total);
      expect(payload.summary.total).toEqual({ amount: totals.total / 100 });
    });
  });

  it('lists the discount as a negative row ahead of the other rows', () => {
    const { payload } = priced({
      discountType: 'fixed',
      discountValue: 10000,
      taxRate: 0.0825,
      longDistanceAmount: 5000,
      applyCardSurcharge: true,
    });
    expect(payload.summary.rows?.slice(0, -1)).toEqual([
      { label: 'Subtotal', amount: 1000 },
      { label: 'Discount', amount: -100 },
      { label: 'Long Distance Travel Fee', amount: 50 },
      { label: 'Tax (8.25%)', amount: 78.38 },
      { label: 'Card/Check Surcharge (3%)', amount: 30.85 },
    ]);
    expect(payload.summary.rows?.at(-1)?.label).toBe('Deposit (50%)');
  });

  it('omits the discount row when there is no discount', () => {
    const labels = priced({}).payload.summary.rows?.map((r) => r.label);
    expect(labels).not.toContain('Discount');
  });

  it('sends only the total when there is nothing to list', () => {
    const payload = buildQuotePdfPayload(
      { ...quoteRow, total: 100000 } as QuoteDetailRow,
      lines,
      [product([])],
      undefined,
    );
    expect(payload.summary).toEqual({ total: { amount: 1000 } });
  });
});

describe('buildQuotePdfPayload Mach brand', () => {
  const build = (row: Partial<QuoteDetailRow> = {}, logoUrl?: string) =>
    buildQuotePdfPayload({ ...quoteRow, ...row }, lines, [], undefined, logoUrl);

  it('sends the quote template with the Mach identity', () => {
    const payload = build({}, 'https://r2.test/machLogo.webp');
    expect(payload).toMatchObject({
      template: 'quote',
      tenant_id: 'mach',
      client: { name: 'Client' },
      organization: { name: 'Mach Snack Bar & Drinks' },
      locale: 'en',
      currency: 'USD',
    });
    expect(payload.brand).toEqual({
      logo_url: 'https://r2.test/machLogo.webp',
      colors: {
        primary: '#91922A',
        on_primary: '#FFFFFF',
        muted_text: '#787878',
      },
      title: 'SERVICE QUOTATION',
    });
    expect(payload.footer).toEqual({
      title: 'MAKE YOUR EVENT UNFORGETTABLE',
      subtitle: 'MACH BAR & DRINKS CORP.',
    });
    expect(payload).not.toHaveProperty('client_name');
    expect(payload).not.toHaveProperty('issue_date');
    expect(payload).not.toHaveProperty('totals');
    expect(payload).not.toHaveProperty('fees');
    expect(payload).not.toHaveProperty('deposit');
  });

  it('omits the logo when the environment configures none', () => {
    expect(build().brand).not.toHaveProperty('logo_url');
  });

  it('cuts a long client name by characters, not by code units', () => {
    const { name } = build({ clientName: '😀'.repeat(130) }).client;
    expect(name).toBe('😀'.repeat(120));
  });
});
