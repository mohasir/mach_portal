import { describe, expect, it } from 'vitest';
import { INVOICE_STATUSES } from '@repo/schemas';
import es from '@/locales/es/invoices.json';
import en from '@/locales/en/invoices.json';
import {
  canDownloadInvoicePdf,
  canRegenerateInvoicePdf,
  canVoidInvoice,
  invoiceStatusColor,
  canSubmitInvoiceSheet,
} from '../helpers';

describe('invoice status', () => {
  it('has a color and a name in both languages for every status', () => {
    for (const status of INVOICE_STATUSES) {
      expect(invoiceStatusColor(status), status).toBeTruthy();
      expect(es.status[status], status).toBeTruthy();
      expect(en.status[status], status).toBeTruthy();
    }
  });

  it('tells paid from partial and voided', () => {
    expect(invoiceStatusColor('paid')).toBe('green');
    expect(invoiceStatusColor('partial')).toBe('gold');
    expect(invoiceStatusColor('voided')).toBe('default');
  });
});

describe('canVoidInvoice', () => {
  it('voids only a live invoice, and only with the void permission', () => {
    expect(canVoidInvoice({ status: 'issued', canVoid: true })).toBe(true);
    expect(canVoidInvoice({ status: 'partial', canVoid: true })).toBe(true);
    expect(canVoidInvoice({ status: 'paid', canVoid: true })).toBe(true);
    expect(canVoidInvoice({ status: 'voided', canVoid: true })).toBe(false);
    expect(canVoidInvoice({ status: 'issued', canVoid: false })).toBe(false);
  });
});

describe('invoice pdf', () => {
  it('downloads the pdf of any invoice except a voided one', () => {
    for (const status of ['issued', 'partial', 'paid'] as const)
      expect(canDownloadInvoicePdf({ status }), status).toBe(true);
    expect(canDownloadInvoicePdf({ status: 'voided' })).toBe(false);
  });

  it('regenerates only a live invoice that already has a pdf, with the permission', () => {
    const live = { status: 'issued', canRegenerate: true, hasPdf: true } as const;
    expect(canRegenerateInvoicePdf(live)).toBe(true);
    expect(canRegenerateInvoicePdf({ ...live, status: 'voided' })).toBe(false);
    expect(canRegenerateInvoicePdf({ ...live, canRegenerate: false })).toBe(false);
    expect(canRegenerateInvoicePdf({ ...live, hasPdf: false })).toBe(false);
  });

  it('has the pdf and notes texts in both languages', () => {
    for (const locale of [es, en]) {
      for (const key of [
        'downloadPdf',
        'regeneratePdf',
        'regenerateConfirmTitle',
        'regenerateConfirmContent',
      ] as const)
        expect(locale.detail[key], key).toBeTruthy();
      expect(locale.settings.notes).toBeTruthy();
      expect(locale.settings.notesCaption).toBeTruthy();
    }
  });
});

describe('canSubmitInvoiceSheet', () => {
  it('asks for a method while the organization has any', () => {
    expect(canSubmitInvoiceSheet({ methodCount: 2, methodId: undefined })).toBe(false);
    expect(canSubmitInvoiceSheet({ methodCount: 2, methodId: 'm1' })).toBe(true);
  });

  it('lets an organization without methods invoice without payment instructions', () => {
    expect(canSubmitInvoiceSheet({ methodCount: 0, methodId: undefined })).toBe(true);
  });

  it('waits until the methods are known', () => {
    expect(canSubmitInvoiceSheet({ methodCount: undefined, methodId: undefined })).toBe(false);
  });
});
