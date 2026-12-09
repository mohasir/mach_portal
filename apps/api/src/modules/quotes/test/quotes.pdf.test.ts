import { computeQuoteTotals, type QuoteTotalsCharge, type QuoteTotalsInput } from '@repo/schemas';
import { describe, expect, it } from 'vitest';
import type { ProductWithGroups } from '../../products/products.resource';
import { buildQuotePdfPayload } from '../quotes.pdf';
import type { QuotePdfContext } from '../quotes.pdfContext';
import type { QuoteChargeDetail, QuoteDetailRow, QuoteLineDetail } from '../quotes.resource';

const option = (id: string, name: string, isActive = true, deletedAt: Date | null = null) => ({
  id,
  optionGroupId: 'g',
  name,
  description: null as string | null,
  isActive,
  sortOrder: 0,
  deletedAt,
});

const group = (
  id: string,
  label: string,
  options: ReturnType<typeof option>[],
  isActive = true,
  deletedAt: Date | null = null,
) => ({
  id,
  productId: 'p1',
  label,
  selectionType: 'select' as const,
  maxSelect: null,
  isActive,
  sortOrder: 0,
  deletedAt,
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
  billingPeriod: null,
  deletedAt: null,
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
  total: 0,
  createdAt: new Date('2026-03-02T15:00:00Z'),
} as unknown as QuoteDetailRow;

const branding: QuotePdfContext['branding'] = {
  logoUrl: null,
  logoKey: null,
  colorPrimary: null,
  colorOnPrimary: null,
  colorTableRowBand: null,
  colorMutedText: null,
  title: null,
  displayName: null,
  email: null,
  phone: null,
  address: null,
  legalName: null,
  taxId: null,
  social: null,
  footerTitle: null,
  footerSubtitle: null,
  footerContact: [],
  locale: 'en',
};

const context: QuotePdfContext = {
  tenantId: 'org_1',
  organizationName: 'Acme',
  currency: 'USD',
  branding,
  eventsActive: true,
  client: { name: 'Client', address: null, phone: null, email: null, documentNumber: null },
};

const lines = [{ productId: 'p1', quantity: 20, subtotal: 100000 }] as unknown as QuoteLineDetail[];

const detailsOf = (catalog: ProductWithGroups[]) =>
  buildQuotePdfPayload(quoteRow, lines, [], catalog, undefined, context).items[0]?.details;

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
      context,
    ).items;
    expect(items).toHaveLength(1);
    expect(items[0]?.details).toEqual([expect.objectContaining({ options: ['Chicken'] })]);
  });

  // The quote of these tests was created on 2026-03-02.
  const before = new Date('2026-03-01T00:00:00Z');
  const after = new Date('2026-03-05T00:00:00Z');

  it('prints a group and an option deleted after the quote was created', () => {
    const details = detailsOf([
      product([
        group('g1', 'Proteins', [option('o1', 'Chicken', true, after)]),
        group('g2', 'Sides', [option('o2', 'Rice', true, after)], true, after),
      ]),
    ]);
    expect(details).toEqual([
      { title: 'Proteins', options: ['Chicken'] },
      { title: 'Sides', options: ['Rice'] },
    ]);
  });

  it('omits what was deleted before the quote was created', () => {
    const details = detailsOf([
      product([
        group('g1', 'Proteins', [option('o1', 'Chicken'), option('o2', 'Beef', true, before)]),
        group('g2', 'Sides', [option('o3', 'Rice', true, before)], true, before),
      ]),
    ]);
    expect(details).toEqual([{ title: 'Proteins', options: ['Chicken'] }]);
  });

  it('omits an inactive option even when it was deleted later', () => {
    const details = detailsOf([
      product([
        group('g1', 'Proteins', [option('o1', 'Chicken'), option('o2', 'Beef', false, after)]),
      ]),
    ]);
    expect(details).toEqual([{ title: 'Proteins', options: ['Chicken'] }]);
  });

  it('keeps the line of a deleted product', () => {
    const items = buildQuotePdfPayload(
      quoteRow,
      lines,
      [],
      [{ ...product([]), deletedAt: before }],
      undefined,
      context,
    ).items;
    expect(items.map((item) => item.description)).toEqual(['Taco Bar']);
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

describe('buildQuotePdfPayload summary rows', () => {
  it('lists one tax per rate from the lines and skips untaxed rates', () => {
    const taxed = [
      { productId: 'p1', quantity: 1, subtotal: 10000, taxRate: 0.08875, taxAmount: 888 },
      { productId: 'p1', quantity: 1, subtotal: 5000, taxRate: 0, taxAmount: 0 },
      { productId: 'p1', quantity: 1, subtotal: 2000, taxRate: 0.08875, taxAmount: 177 },
      { productId: 'p1', quantity: 1, subtotal: 1000, taxRate: 0.16, taxAmount: 160 },
    ] as unknown as QuoteLineDetail[];
    const { summary } = buildQuotePdfPayload(
      { ...quoteRow, taxAmount: 1225 } as QuoteDetailRow,
      taxed,
      [],
      [product([])],
      undefined,
      context,
    );
    expect(summary.rows).toEqual([
      { label: 'Subtotal', amount: 180 },
      { label: 'Tax (8.88%)', amount: 10.65 },
      { label: 'Tax (16%)', amount: 1.6 },
    ]);
  });

  it('still lists the stored tax of a quote whose lines carry none of it', () => {
    const { summary } = buildQuotePdfPayload(
      { ...quoteRow, taxAmount: 900 } as QuoteDetailRow,
      [],
      [],
      [product([])],
      undefined,
      context,
    );
    expect(summary.rows).toEqual([
      { label: 'Subtotal', amount: 0 },
      { label: 'Tax', amount: 9 },
    ]);
  });

  it('folds the rows beyond the limit of the PDF service into one that keeps the sum', () => {
    const charges = Array.from({ length: 12 }, (_, i) => ({
      name: `Charge ${i + 1}`,
      kind: 'fixed',
      value: 100,
      amount: 100,
    })) as unknown as QuoteChargeDetail[];
    const { summary } = buildQuotePdfPayload(
      quoteRow as QuoteDetailRow,
      [],
      charges,
      [product([])],
      undefined,
      context,
    );
    expect(summary.rows).toHaveLength(10);
    expect(summary.rows?.[0]).toEqual({ label: 'Subtotal', amount: 0 });
    expect(summary.rows?.at(-1)).toEqual({ label: 'Other', amount: 4 });
    expect(summary.rows?.slice(1, -1)).toHaveLength(8);
  });

  it('lists every applied charge after the tax, with its rate when it is a percent', () => {
    const charges = [
      { name: 'Flete', kind: 'fixed', value: 2500, amount: 2500 },
      { name: 'Recargo por tarjeta', kind: 'percent', value: 0.045, amount: 495 },
      { name: 'Sin monto', kind: 'fixed', value: 0, amount: 0 },
    ] as unknown as QuoteChargeDetail[];
    const { summary } = buildQuotePdfPayload(
      { ...quoteRow, taxAmount: 1000 } as QuoteDetailRow,
      [
        { productId: 'p1', quantity: 1, subtotal: 10000, taxRate: 0.1, taxAmount: 1000 },
      ] as unknown as QuoteLineDetail[],
      charges,
      [product([])],
      undefined,
      context,
    );
    expect(summary.rows).toEqual([
      { label: 'Subtotal', amount: 100 },
      { label: 'Tax (10%)', amount: 10 },
      { label: 'Flete', amount: 25 },
      { label: 'Recargo por tarjeta (4.5%)', amount: 4.95 },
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
    payload: buildQuotePdfPayload(row, savedLines, savedCharges, [product([])], undefined, context),
  };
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
      expect(payload.summary.total).toEqual({ amount: totals.total / 100 });
    });
  });

  it('lists the discount as a negative row ahead of the taxes and charges', () => {
    const { payload } = priced(
      { lines: mixed, charges },
      { discountType: 'fixed', discountValue: 10000 },
    );
    expect(payload.summary.rows?.slice(0, -1)).toEqual([
      { label: 'Subtotal', amount: 1000 },
      { label: 'Discount', amount: -100 },
      { label: 'Tax (8.25%)', amount: 44.55 },
      { label: 'Charge 1', amount: 50 },
      { label: 'Charge 2 (3%)', amount: 28.34 },
    ]);
    expect(payload.summary.rows?.at(-1)?.label).toBe('Deposit (50%)');
  });

  it('omits the discount row when there is no discount', () => {
    const labels = priced({ lines: untaxed }, {}).payload.summary.rows?.map((r) => r.label);
    expect(labels).not.toContain('Discount');
  });
});

describe('buildQuotePdfPayload event location', () => {
  const locationOf = (place: Partial<QuoteDetailRow>) =>
    buildQuotePdfPayload(
      { ...quoteRow, ...place } as QuoteDetailRow,
      lines,
      [],
      [],
      undefined,
      context,
    ).event?.location;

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

describe('buildQuotePdfPayload organization', () => {
  const build = (patch: Partial<QuotePdfContext> = {}, row: Partial<QuoteDetailRow> = {}) =>
    buildQuotePdfPayload({ ...quoteRow, ...row } as QuoteDetailRow, [], [], [], undefined, {
      ...context,
      ...patch,
    });

  it('sends the quote template with the organization name and no brand by default', () => {
    const payload = build({}, { total: 123456 });
    expect(payload).toMatchObject({
      template: 'quote',
      tenant_id: 'org_1',
      locale: 'en',
      currency: 'USD',
      summary: { total: { amount: 1234.56 } },
    });
    expect(payload.summary.rows).toBeUndefined();
    expect(payload.organization).toEqual({ name: 'Acme' });
    expect(payload).not.toHaveProperty('brand');
    expect(payload).not.toHaveProperty('footer');
  });

  it('maps the whole branding', () => {
    const payload = build({
      branding: {
        ...branding,
        logoUrl: 'https://r2/logo.png',
        logoKey: 'logo.png',
        colorPrimary: '#111111',
        colorOnPrimary: '#222222',
        colorTableRowBand: '#333333',
        colorMutedText: '#444444',
        title: 'Proforma',
        displayName: 'Acme Studio',
        email: 'a@acme.test',
        phone: '555',
        address: 'Calle 1',
        legalName: 'Acme S.A.',
        taxId: 'J031',
        social: '@acme',
        footerTitle: 'Gracias',
        footerSubtitle: 'Hacemos eventos',
        footerContact: ['acme.test', '555'],
      },
    });
    expect(payload.brand).toEqual({
      logo_url: 'https://r2/logo.png',
      colors: {
        primary: '#111111',
        on_primary: '#222222',
        muted_text: '#444444',
      },
      title: 'Proforma',
    });
    expect(payload.organization).toEqual({
      name: 'Acme Studio',
      email: 'a@acme.test',
      phone: '555',
      address: 'Calle 1',
      legal_name: 'Acme S.A.',
      tax_id: 'J031',
      social: '@acme',
    });
    expect(payload.footer).toEqual({
      title: 'Gracias',
      subtitle: 'Hacemos eventos',
      contact: ['acme.test', '555'],
    });
  });

  it('prints the organization phone formatted by its country', () => {
    const phoneOf = (phone: string) =>
      build({ branding: { ...branding, phone } }).organization.phone;
    expect(phoneOf('+12125550100')).toBe('+1 (212) 555-0100');
    expect(phoneOf('+50588881234')).toBe('+505 8888-1234');
  });

  it('prints the client phone formatted by its country', () => {
    const client = { ...context.client, phone: '+12125550100' };
    expect(build({ client }).client.phone).toBe('+1 (212) 555-0100');
  });

  it('leaves date, type and time out without the events module, keeping the place', () => {
    const quote = {
      ...quoteRow,
      eventDate: '2026-12-20',
      eventTime: '18:00',
      eventTypeName: 'Wedding',
    };
    const eventOf = (row: typeof quote) =>
      buildQuotePdfPayload(row, lines, [], [], undefined, { ...context, eventsActive: false })
        .event;

    expect(eventOf({ ...quote, address: 'Main St 1' })).toEqual({ location: 'Main St 1' });
    expect(eventOf({ ...quote, address: null, region: null, locality: null })).toBeUndefined();
  });

  it('sends only what is configured', () => {
    const payload = build({ branding: { ...branding, colorPrimary: '#111111' } });
    expect(payload.brand).toStrictEqual({ colors: { primary: '#111111' } });
    expect(JSON.stringify({ b: payload.brand, o: payload.organization })).not.toMatch(/null|""/);
  });

  it('cuts an organization name longer than the contract allows', () => {
    expect(build({ organizationName: 'a'.repeat(150) }).organization.name).toHaveLength(120);
  });

  it('dates the quote by the day it was created in the business timezone', () => {
    const payload = build({}, { createdAt: new Date('2026-03-02T02:00:00Z') });
    expect(payload.issue_date).toBe('2026-03-01');
  });

  it('writes its own texts in Spanish', () => {
    const included = { ...group('g1', 'Base', [option('o1', 'A')]), selectionType: 'included' };
    const choose = { ...group('g2', 'Salsas', [option('o2', 'B')]), maxSelect: 2 };
    const payload = buildQuotePdfPayload(
      { ...quoteRow, discountAmount: 1000, taxAmount: 700 } as QuoteDetailRow,
      [
        { productId: 'p1', quantity: 1, subtotal: 10000, taxRate: 0.07, taxAmount: 700 },
      ] as unknown as QuoteLineDetail[],
      [],
      [product([included, choose] as ProductWithGroups['optionGroups'])],
      undefined,
      { ...context, branding: { ...branding, locale: 'es' } },
    );
    expect(payload.items[0]?.details?.map((d) => d.title)).toEqual([
      'Base (Incluido)',
      'Salsas (Elige hasta 2)',
    ]);
    expect(payload.summary.rows?.map((r) => r.label)).toEqual([
      'Subtotal',
      'Descuento',
      'Impuesto (7%)',
    ]);
  });

  it('writes the tax without a rate in Spanish', () => {
    const payload = build({ branding: { ...branding, locale: 'es' } }, { taxAmount: 900 });
    expect(payload.summary.rows?.map((r) => r.label)).toEqual(['Subtotal', 'Impuesto']);
  });
});

describe('buildQuotePdfPayload client', () => {
  const build = (client: QuotePdfContext['client']) =>
    buildQuotePdfPayload(quoteRow, [], [], [], undefined, { ...context, client });

  it('sends the client as one object with its contact details', () => {
    const payload = build({
      name: 'Ana',
      address: 'Calle 1',
      phone: '555',
      email: 'ana@example.com',
      documentNumber: 'V-1',
    });
    expect(payload.client).toStrictEqual({
      name: 'Ana',
      address: 'Calle 1',
      phone: '555',
      email: 'ana@example.com',
      document_number: 'V-1',
    });
    expect(payload).not.toHaveProperty('client_name');
  });

  it('omits the details the client does not have', () => {
    expect(
      build({ name: 'Ana', address: null, phone: '', email: null, documentNumber: null }).client,
    ).toStrictEqual({ name: 'Ana' });
  });

  it('cuts every value to what the contract allows without splitting a character', () => {
    const { client } = build({
      name: 'n'.repeat(119) + '🎉x',
      address: 'a'.repeat(240),
      phone: null,
      email: null,
      documentNumber: null,
    });
    expect(client.name).toBe('n'.repeat(119) + '🎉');
    expect(client.address).toHaveLength(120);
  });
});

describe('buildQuotePdfPayload period', () => {
  const recurring = [
    {
      productId: 'p1',
      quantity: 1,
      subtotal: 100000,
      periodType: 'month',
      periodStart: '2027-03-01',
    },
  ] as unknown as QuoteLineDetail[];

  it('names the period of a recurring line in its description', () => {
    const payload = buildQuotePdfPayload(
      quoteRow,
      recurring,
      [],
      [product([])],
      undefined,
      context,
    );
    expect(payload.items[0]?.description).toBe('Taco Bar (March 2027)');
  });

  it('leaves a one-off line with the product name', () => {
    const payload = buildQuotePdfPayload(quoteRow, lines, [], [product([])], undefined, context);
    expect(payload.items[0]?.description).toBe('Taco Bar');
  });
});
