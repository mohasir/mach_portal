import { boolean, check, pgTable, integer, numeric, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { tenantId } from './tenantColumn';
import { tenantIsolationPolicy } from '../rls/policy';

// One row per tenant. Business defaults that feed the quote cascade
export const appSettings = pgTable(
  'app_settings',
  {
    tenantId: tenantId().primaryKey(),
    depositRate: numeric('deposit_rate', { mode: 'number', precision: 4, scale: 3 })
      .notNull()
      .default(0.5),
    // Whether new quotes start with the default deposit rate or with no deposit.
    requireDeposit: boolean('require_deposit').notNull().default(true),
    quoteValidityMonths: integer('quote_validity_months').notNull().default(3),
    quoteSeqStart: integer('quote_seq_start').notNull().default(1),
    currency: text('currency').notNull().default('USD'), // ISO 4217 currency code
    catalogSortable: boolean('catalog_sortable').notNull().default(true),
    optionsSelectionDeadlineDays: integer('options_selection_deadline_days').notNull().default(7),
    allowSelectOptionsAtQuote: boolean('allow_select_options_at_quote').notNull().default(true),
    hideStaleQuotes: boolean('hide_stale_quotes').notNull().default(true),
    // Rate a new product starts with; quote lines copy their product's rate, never this one.
    defaultTaxRate: numeric('default_tax_rate', { mode: 'number', precision: 6, scale: 5 })
      .notNull()
      .default(0),
    // Whether creating and invoicing a quote also registers its full payment.
    invoiceSettlement: text('invoice_settlement').notNull().default('ask'),
    // Free text printed on every invoice PDF of the organization.
    invoiceNotes: text('invoice_notes'),
    // Signature printed on every invoice PDF; the name and title only go with an image.
    invoiceSignatureUrl: text('invoice_signature_url'),
    invoiceSignatureKey: text('invoice_signature_key'),
    invoiceSignatureName: text('invoice_signature_name'),
    invoiceSignatureTitle: text('invoice_signature_title'),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    check('app_settings_invoice_settlement_check', sql`${t.invoiceSettlement} in ('never', 'ask', 'always')`),
    tenantIsolationPolicy('app_settings'),
  ],
).enableRLS();
