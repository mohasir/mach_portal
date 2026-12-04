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
        table_row_band: '#F3F3F1',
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
  });

  it('omits the logo when the environment configures none', () => {
    expect(build().brand).not.toHaveProperty('logo_url');
  });

  it('cuts a long client name by characters, not by code units', () => {
    const { name } = build({ clientName: '😀'.repeat(130) }).client;
    expect(name).toBe('😀'.repeat(120));
  });
});
