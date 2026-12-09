import { z } from 'zod';
import { pastOrTodayDate } from './fields';
import { listQuerySchema } from './pagination';
import { createQuoteSchema } from './quotes';

export const INVOICE_SETTLEMENTS = ['never', 'ask', 'always'] as const;
export const invoiceSettlementSchema = z.enum(INVOICE_SETTLEMENTS);
export type InvoiceSettlement = z.infer<typeof invoiceSettlementSchema>;

export const INVOICE_STORED_STATUSES = ['issued', 'voided'] as const;
// Shown status: the stored one, refined by how much of the quote is paid.
export const INVOICE_STATUSES = ['issued', 'partial', 'paid', 'voided'] as const;
export const invoiceStatusSchema = z.enum(INVOICE_STATUSES);
export type InvoiceStatus = z.infer<typeof invoiceStatusSchema>;

export const INVOICE_PREFIX_MAX = 10;
export const INVOICE_VOID_REASON_MAX = 500;
export const INVOICE_NOTES_MAX = 1000;
export const INVOICE_SIGNATURE_TEXT_MAX = 60;
export const INVOICE_SIGNATURE_MAX_SIZE_BYTES = 2 * 1024 * 1024;
export const INVOICE_SIGNATURE_ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

const signatureText = z
  .string()
  .trim()
  .max(INVOICE_SIGNATURE_TEXT_MAX, 'invoices:validation.signatureTextTooLong')
  .default('');

export const invoicesListQuerySchema = listQuerySchema.extend({
  sortBy: z.enum(['issuedAt', 'total', 'number']).default('issuedAt'),
  status: invoiceStatusSchema.optional(),
  dateFrom: z.iso.date().optional(),
  dateTo: z.iso.date().optional(),
  clientIds: z.array(z.uuid()).max(100).optional(),
});
export type InvoicesListQuery = z.infer<typeof invoicesListQuerySchema>;

export const createInvoiceSchema = z.object({
  quoteId: z.uuid(),
  paymentMethodId: z.uuid().optional(),
});
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;

export const voidInvoiceSchema = z.object({
  id: z.uuid(),
  reason: z
    .string()
    .trim()
    .min(1, 'invoices:validation.reasonRequired')
    .max(INVOICE_VOID_REASON_MAX, 'invoices:validation.reasonTooLong'),
});
export type VoidInvoiceInput = z.infer<typeof voidInvoiceSchema>;

export const createAndInvoiceSchema = z.object({
  // A saved draft to graduate and invoice; without it a new quote is created.
  quoteId: z.uuid().optional(),
  data: createQuoteSchema,
  paymentMethodId: z.uuid(),
  collect: z.boolean(),
  // The business's own today, so the automatic payment is dated on the day the client lives.
  paidAt: pastOrTodayDate('events.validation.paidAtFuture').optional(),
});
export type CreateAndInvoiceInput = z.infer<typeof createAndInvoiceSchema>;

export const updateInvoiceSettingsSchema = z.object({
  prefix: z
    .string()
    .trim()
    .regex(
      new RegExp(`^[A-Za-z0-9]{1,${INVOICE_PREFIX_MAX}}$`),
      'invoices:validation.prefixInvalid',
    ),
  settlement: invoiceSettlementSchema,
  notes: z.string().trim().max(INVOICE_NOTES_MAX, 'invoices:validation.notesTooLong').default(''),
  signatureName: signatureText,
  signatureTitle: signatureText,
});
export type UpdateInvoiceSettingsInput = z.infer<typeof updateInvoiceSettingsSchema>;
