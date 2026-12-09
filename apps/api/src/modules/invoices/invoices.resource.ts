import type { BillingPeriod, InvoiceStatus } from '@repo/schemas';
import { derivePaymentStatus } from '../payments/payments.resource';

// Voided wins; otherwise the status follows how much of the quote is paid.
export function deriveInvoiceStatus(
  stored: string,
  total: number,
  totalPaid: number,
): InvoiceStatus {
  if (stored === 'voided') return 'voided';
  const payment = derivePaymentStatus(total, totalPaid);
  return payment === 'pending' ? 'issued' : payment;
}

export type InvoiceListRow = {
  id: string;
  number: string;
  quoteId: string;
  quoteNumber: string;
  clientName: string;
  issuedAt: Date;
  total: number;
  storedStatus: string;
  totalPaid: number;
};

export const invoiceListItemResource = (row: InvoiceListRow) => ({
  id: row.id,
  number: row.number,
  quoteId: row.quoteId,
  quoteNumber: row.quoteNumber,
  clientName: row.clientName,
  issuedAt: row.issuedAt,
  total: row.total,
  totalPaid: row.totalPaid,
  status: deriveInvoiceStatus(row.storedStatus, row.total, row.totalPaid),
});

export type InvoiceDetailRow = InvoiceListRow & {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  clientType: string | null;
  documentType: string | null;
  documentNumber: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  clientAddress: string | null;
  paymentMethodName: string | null;
  paymentMethodType: string | null;
  paymentMethodDetails: Record<string, string> | null;
  voidedAt: Date | null;
  voidReason: string | null;
  pdfUrl: string | null;
  pdfKey: string | null;
  pdfGeneratedAt: Date | null;
};

export type InvoiceLineRow = {
  kind: string;
  name: string;
  unitName: string | null;
  quantity: number | null;
  amount: number;
  taxRate: number | null;
  taxAmount: number;
  periodType: BillingPeriod | null;
  periodStart: string | null;
};

export const invoiceDetailResource = (row: InvoiceDetailRow, lineRows: InvoiceLineRow[]) => ({
  ...invoiceListItemResource(row),
  paymentStatus: derivePaymentStatus(row.total, row.totalPaid),
  subtotal: row.subtotal,
  discountAmount: row.discountAmount,
  taxAmount: row.taxAmount,
  clientType: row.clientType,
  documentType: row.documentType,
  documentNumber: row.documentNumber,
  clientEmail: row.clientEmail,
  clientPhone: row.clientPhone,
  clientAddress: row.clientAddress,
  paymentMethod: row.paymentMethodName
    ? {
        name: row.paymentMethodName,
        type: row.paymentMethodType,
        details: row.paymentMethodDetails ?? {},
      }
    : null,
  voidedAt: row.voidedAt,
  voidReason: row.voidReason,
  // A voided invoice never hands out its file, even when one was generated before.
  pdfUrl: row.storedStatus === 'voided' ? null : row.pdfUrl,
  pdfGeneratedAt: row.storedStatus === 'voided' ? null : row.pdfGeneratedAt,
  lines: lineRows
    .filter((l) => l.kind === 'line')
    .map((l) => ({
      name: l.name,
      unitName: l.unitName,
      quantity: l.quantity,
      amount: l.amount,
      taxRate: l.taxRate,
      taxAmount: l.taxAmount,
      periodType: l.periodType,
      periodStart: l.periodStart,
    })),
  charges: lineRows
    .filter((l) => l.kind === 'charge')
    .map((l) => ({ name: l.name, amount: l.amount })),
});
