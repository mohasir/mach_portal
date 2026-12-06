import { date, index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { paymentMethods, paymentMethodTypeEnum } from './paymentMethods';
import { quotes } from './quotes';
import { tenantId } from './tenantColumn';
import { tenantIsolationPolicy } from '../rls/policy';

export const quotePayments = pgTable(
  'quote_payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id),
    // Null for payments recorded before the catalog; name and type are copied so that editing the
    // method never rewrites the history.
    paymentMethodId: uuid('payment_method_id').references(() => paymentMethods.id, {
      onDelete: 'restrict',
    }),
    methodName: text('method_name').notNull(),
    methodType: paymentMethodTypeEnum('method_type').notNull(),
    amount: integer('amount').notNull(),
    paidAt: date('paid_at', { mode: 'string' }).notNull(),
    reference: text('reference'),
    notes: text('notes'),
    createdById: text('created_by_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('quote_payments_tenant_idx').on(t.tenantId),
    index('quote_payments_quote_idx').on(t.quoteId),
    tenantIsolationPolicy('quote_payments'),
  ],
).enableRLS();

export const quotePaymentAttachments = pgTable(
  'quote_payment_attachments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => quotePayments.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    url: text('url').notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    size: integer('size').notNull(),
    createdById: text('created_by_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('quote_payment_attachments_tenant_idx').on(t.tenantId),
    tenantIsolationPolicy('quote_payment_attachments'),
  ],
).enableRLS();
