import {
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import type { BillingPeriod } from '@repo/schemas';
import { user } from './auth';
import { quotes } from './quotes';
import { tenantId } from './tenantColumn';
import { tenantIsolationPolicy } from '../rls/policy';

// Frozen copy of a quote at the moment it is billed: later edits to the client, the products or
// the payment method never reach it. Payment progress is not stored, it is derived from the
// quote's payments.
export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id),
    // Only 'invoice' today; reserved so credit notes can share the table and its numbering.
    type: text('type').notNull().default('invoice'),
    seq: integer('seq').notNull(),
    number: text('number').notNull(),
    status: text('status').notNull().default('issued'),
    issuedAt: timestamp('issued_at').defaultNow().notNull(),
    subtotal: integer('subtotal').notNull().default(0),
    discountAmount: integer('discount_amount').notNull().default(0),
    taxAmount: integer('tax_amount').notNull().default(0),
    total: integer('total').notNull().default(0),
    clientName: text('client_name').notNull(),
    clientType: text('client_type'),
    documentType: text('document_type'),
    documentNumber: text('document_number'),
    clientEmail: text('client_email'),
    clientPhone: text('client_phone'),
    clientAddress: text('client_address'),
    paymentMethodName: text('payment_method_name'),
    paymentMethodType: text('payment_method_type'),
    paymentMethodDetails: jsonb('payment_method_details').$type<Record<string, string>>(),
    pdfUrl: text('pdf_url'),
    pdfKey: text('pdf_key'),
    pdfGeneratedAt: timestamp('pdf_generated_at'),
    voidedAt: timestamp('voided_at'),
    voidedById: text('voided_by_id').references(() => user.id, { onDelete: 'set null' }),
    voidReason: text('void_reason'),
    createdById: text('created_by_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    unique('invoices_tenant_number_unique').on(t.tenantId, t.number),
    unique('invoices_tenant_type_seq_unique').on(t.tenantId, t.type, t.seq),
    // One active invoice per quote; a voided one frees the quote for a new invoice.
    uniqueIndex('invoices_active_quote_uidx')
      .on(t.quoteId)
      .where(sql`${t.status} <> 'voided'`),
    index('invoices_tenant_issued_idx').on(t.tenantId, t.issuedAt),
    check('invoices_type_check', sql`${t.type} = 'invoice'`),
    check('invoices_status_check', sql`${t.status} in ('issued', 'voided')`),
    tenantIsolationPolicy('invoices'),
  ],
).enableRLS();

export const invoiceLines = pgTable(
  'invoice_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    // A product line or an extra charge copied from the quote.
    kind: text('kind').notNull(),
    name: text('name').notNull(),
    unitName: text('unit_name'),
    quantity: integer('quantity'),
    // The line subtotal or the charge amount.
    amount: integer('amount').notNull(),
    taxRate: numeric('tax_rate', { mode: 'number', precision: 6, scale: 5 }),
    taxAmount: integer('tax_amount').notNull().default(0),
    // Copied from the quote line: the periodicity and the first day of the period it bills.
    periodType: text('period_type').$type<BillingPeriod>(),
    periodStart: date('period_start', { mode: 'string' }),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [
    check('invoice_lines_period_check', sql`(period_type IS NULL) = (period_start IS NULL)`),
    index('invoice_lines_tenant_invoice_idx').on(t.tenantId, t.invoiceId),
    check('invoice_lines_kind_check', sql`${t.kind} in ('line', 'charge')`),
    tenantIsolationPolicy('invoice_lines'),
  ],
).enableRLS();

// One row per organization and document type: the prefix and the next number to hand out.
export const documentSequences = pgTable(
  'document_sequences',
  {
    tenantId: tenantId(),
    documentType: text('document_type').notNull(),
    prefix: text('prefix').notNull(),
    nextValue: integer('next_value').notNull().default(1),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.documentType] }),
    tenantIsolationPolicy('document_sequences'),
  ],
).enableRLS();
