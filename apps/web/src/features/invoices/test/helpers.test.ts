import { describe, expect, it } from 'vitest';
import { INVOICE_STATUSES } from '@repo/schemas';
import es from '@/locales/es/invoices.json';
import en from '@/locales/en/invoices.json';
import { canVoidInvoice, invoiceStatusColor } from '../helpers';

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
