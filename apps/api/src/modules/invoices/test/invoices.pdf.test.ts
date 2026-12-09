import { describe, expect, it } from 'vitest';
import { buildInvoicePdfPayload } from '../invoices.pdf';
import type { InvoicePdfContext } from '../invoices.pdfContext';
import type { InvoiceDetailRow, InvoiceLineRow } from '../invoices.resource';

const branding: InvoicePdfContext['branding'] = {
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

const context: InvoicePdfContext = {
  tenantId: 'org_a',
  organizationName: 'Org A',
  currency: 'USD',
  branding,
  notes: null,
  signature: null,
};

const row: InvoiceDetailRow = {
  id: 'i1',
  number: 'INV-000007',
  quoteId: 'q1',
  quoteNumber: 'QUO-1',
  clientName: 'Ana Pérez',
  issuedAt: new Date('2026-03-04T15:00:00Z'),
  total: 11800,
  storedStatus: 'issued',
  totalPaid: 0,
  subtotal: 10000,
  discountAmount: 1000,
  taxAmount: 1800,
  clientType: 'person',
  documentType: 'id',
  documentNumber: '123',
  clientEmail: 'ana@test.dev',
  clientPhone: '+1 555',
  clientAddress: 'Main St 1',
  paymentMethodName: 'Bank transfer',
  paymentMethodType: 'bank',
  // Inserted out of display order on purpose: jsonb does not keep it either.
  paymentMethodDetails: { accountNumber: '0001', bankName: 'ACME', holder: 'Org A SAC' },
  voidedAt: null,
  voidReason: null,
  pdfUrl: null,
  pdfKey: null,
  pdfGeneratedAt: null,
};

const line = (over: Partial<InvoiceLineRow> = {}): InvoiceLineRow => ({
  kind: 'line',
  name: 'Taco Bar',
  unitName: null,
  quantity: 2,
  amount: 10000,
  taxRate: 0.18,
  taxAmount: 1800,
  periodType: null,
  periodStart: null,
  ...over,
});
const charge = (name: string, amount: number): InvoiceLineRow => ({
  kind: 'charge',
  name,
  unitName: null,
  quantity: null,
  amount,
  taxRate: null,
  taxAmount: 0,
  periodType: null,
  periodStart: null,
});

const build = (over: Partial<InvoicePdfContext> = {}, r = row, lines = [line()]) =>
  buildInvoicePdfPayload(r, lines, { ...context, ...over });

describe('buildInvoicePdfPayload', () => {
  it('names the period of a recurring line in its description', () => {
    const payload = build({}, row, [line({ periodType: 'month', periodStart: '2027-03-01' })]);
    expect(payload.items[0]?.description).toBe('Taco Bar (March 2027)');
  });

  it('maps the frozen copy of the invoice', () => {
    const payload = build();
    expect(payload).toMatchObject({
      template: 'invoice',
      tenant_id: 'org_a',
      locale: 'en',
      currency: 'USD',
      document_number: 'INV-000007',
      issue_date: '2026-03-04',
      summary: { total: { amount: 118 } },
      organization: { name: 'Org A' },
      client: {
        name: 'Ana Pérez',
        document_number: '123',
        address: 'Main St 1',
        phone: '+1 555',
        email: 'ana@test.dev',
      },
      items: [{ description: 'Taco Bar', quantity: 2, total: 100 }],
    });
  });

  it('turns the discount, the taxes by rate and the charges into summary rows after the subtotal', () => {
    const payload = build({}, row, [
      line(),
      line({ name: 'Water', amount: 0, taxRate: 0.1, taxAmount: 0 }),
      charge('Delivery', 0),
      charge('Service', 500),
    ]);
    expect(payload.summary.rows).toEqual([
      { label: 'Subtotal', amount: 100 },
      { label: 'Discount', amount: -10 },
      { label: 'Tax (18%)', amount: 18 },
      { label: 'Service', amount: 5 },
    ]);
  });

  it('omits what the invoice template does not print', () => {
    const payload = build() as unknown as Record<string, unknown>;
    for (const key of [
      'status',
      'event',
      'services',
      'deposit',
      'fees',
      'totals',
      'terms_and_conditions',
    ])
      expect(payload).not.toHaveProperty(key);
    expect(payload['items']).toEqual([{ description: 'Taco Bar', quantity: 2, total: 100 }]);
  });

  it('labels the payment details in the invoice language and in the order the type shows them', () => {
    expect(build().payment_instructions).toEqual({
      name: 'Bank transfer',
      details: ['Bank: ACME', 'Account holder: Org A SAC', 'Account number: 0001'],
    });
    const spanish = build({ branding: { ...branding, locale: 'es' } });
    expect(spanish.payment_instructions?.details).toEqual([
      'Banco: ACME',
      'Titular: Org A SAC',
      'Número de cuenta: 0001',
    ]);
  });

  it('drops detail keys the type does not ask for', () => {
    const odd = { ...row, paymentMethodDetails: { bankName: 'ACME', paymentLink: 'x', junk: 'y' } };
    expect(build({}, odd).payment_instructions?.details).toEqual(['Bank: ACME']);
  });

  it('drops blank detail values and the details key when none is left', () => {
    const blank = { ...row, paymentMethodDetails: { bankName: '  ', accountNumber: '' } };
    expect(build({}, blank).payment_instructions).toEqual({ name: 'Bank transfer' });
  });

  it('cuts the instructions to the limits of the pdf service, by characters', () => {
    const long = {
      ...row,
      paymentMethodName: 'N'.repeat(80),
      paymentMethodDetails: { bankName: '😀'.repeat(400), holder: 'H' },
    };
    const { name, details } = build({}, long).payment_instructions!;
    expect(Array.from(name)).toHaveLength(60);
    expect(Array.from(details![0]!)).toHaveLength(320);
    expect(details![1]).toBe('Account holder: H');
  });

  it('sends no instructions when the invoice has no payment method', () => {
    const none = { ...row, paymentMethodName: null, paymentMethodDetails: null };
    expect(build({}, none)).not.toHaveProperty('payment_instructions');
  });

  it('sends the notes cut to 1000 characters, and none when blank', () => {
    expect(build({ notes: 'Not a tax document' }).notes).toBe('Not a tax document');
    expect(Array.from(build({ notes: '😀'.repeat(1200) }).notes!)).toHaveLength(1000);
    expect(build({ notes: '   ' })).not.toHaveProperty('notes');
    expect(build({ notes: null })).not.toHaveProperty('notes');
  });

  it('sends the signature with the name and title that are set, each cut to 60 characters', () => {
    const url = 'https://files.test/signature.png';
    expect(build({ signature: { url, name: 'Ana Ruiz', title: 'Manager' } }).signature).toEqual({
      url,
      name: 'Ana Ruiz',
      title: 'Manager',
    });
    expect(build({ signature: { url, name: null, title: '  ' } }).signature).toEqual({ url });
    const { name } = build({ signature: { url, name: 'N'.repeat(80), title: null } }).signature!;
    expect(Array.from(name!)).toHaveLength(60);
  });

  it('sends no signature when the organization has none', () => {
    expect(build()).not.toHaveProperty('signature');
  });

  it('prints the client phone formatted by its country', () => {
    expect(build({}, { ...row, clientPhone: '+50588881234' }).client.phone).toBe('+505 8888-1234');
  });

  it('sends only the client fields that have a value, each cut to 120 characters', () => {
    const sparse = {
      ...row,
      clientName: 'N'.repeat(150),
      documentNumber: null,
      clientEmail: '  ',
      clientAddress: 'A'.repeat(200),
    };
    const { client } = build({}, sparse);
    expect(Array.from(client.name)).toHaveLength(120);
    expect(client).not.toHaveProperty('document_number');
    expect(client).not.toHaveProperty('email');
    expect(Array.from(client.address!)).toHaveLength(120);
  });

  it('is built from the invoice copy alone', () => {
    expect(buildInvoicePdfPayload.length).toBe(3);
  });
});
