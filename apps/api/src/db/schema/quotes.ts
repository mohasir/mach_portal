import {
  pgTable,
  uuid,
  text,
  integer,
  numeric,
  date,
  pgEnum,
  timestamp,
  boolean,
  unique,
  index,
  primaryKey,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import type { BillingPeriod } from '@repo/schemas';
import { clients } from './clients';
import { eventTypes } from './eventTypes';
import { products, optionGroups, options } from './catalog';
import { unitsOfMeasure } from './unitsOfMeasure';
import { user } from './auth';
import { tenantId } from './tenantColumn';
import { tenantIsolationPolicy } from '../rls/policy';

export const discountTypeEnum = pgEnum('discount_type', ['fixed', 'percent']);

// Fixed pipeline catalog shared by every tenant, so it has no tenant_id; each tenant's label,
// color and description overrides live in quote_stage_settings.
export const quoteStages = pgTable('quote_stages', {
  id: integer('id').primaryKey(),
  label: text('label').notNull(),
  color: text('color').notNull(), // hex, e.g. '#faad14' — picked via ColorPicker
  description: text('description'),
  sortOrder: integer('sort_order').notNull(),
});

// Per-tenant presentation overrides of the global stages; a null column falls back to the
// default in `quote_stages`.
export const quoteStageSettings = pgTable(
  'quote_stage_settings',
  {
    tenantId: tenantId(),
    stageId: integer('stage_id')
      .notNull()
      .references(() => quoteStages.id),
    label: text('label'),
    color: text('color'),
    description: text('description'),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.stageId] }),
    tenantIsolationPolicy('quote_stage_settings'),
  ],
).enableRLS();

export const quotes = pgTable(
  'quotes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    seq: integer('seq').notNull(),
    number: text('number').notNull(), // 'QUOYYYYMMDD-NNNNNN'
    clientId: uuid('client_id')
      .notNull()
      .references(() => clients.id),
    eventTypeId: uuid('event_type_id').references(() => eventTypes.id),
    eventDate: date('event_date', { mode: 'string' }),
    eventTime: text('event_time'),
    country: text('country'),
    region: text('region'),
    locality: text('locality'),
    address: text('address'),
    notes: text('notes'),
    clientNotes: text('client_notes'),
    subtotal: integer('subtotal').notNull().default(0),
    discountType: discountTypeEnum('discount_type'),
    discountValue: numeric('discount_value', { mode: 'number', precision: 10, scale: 5 }),
    discountAmount: integer('discount_amount').notNull().default(0),
    taxAmount: integer('tax_amount').notNull().default(0),
    total: integer('total').notNull().default(0),
    depositRate: numeric('deposit_rate', { mode: 'number', precision: 4, scale: 3 })
      .notNull()
      .default(0.5),
    depositAmount: integer('deposit_amount').notNull().default(0),
    depositPaid: boolean('deposit_paid').default(false).notNull(),
    balancePaid: boolean('balance_paid').default(false).notNull(),
    stageId: integer('stage_id')
      .notNull()
      .default(1) // QUOTE_STAGE.PENDING
      .references(() => quoteStages.id),
    isDraft: boolean('is_draft').notNull().default(true),
    selectOptionsAtQuote: boolean('select_options_at_quote').notNull().default(false),
    validUntil: date('valid_until', { mode: 'string' }),
    createdById: text('created_by_id').references(() => user.id, { onDelete: 'set null' }),
    assignedToId: text('assigned_to_id').references(() => user.id, { onDelete: 'set null' }),
    pdfUrl: text('pdf_url'),
    pdfKey: text('pdf_key'),
    pdfGeneratedAt: timestamp('pdf_generated_at'),
    archivedAt: timestamp('archived_at'),
    archivedById: text('archived_by_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    unique('quotes_tenant_seq_unique').on(t.tenantId, t.seq),
    unique('quotes_tenant_number_unique').on(t.tenantId, t.number),
    tenantIsolationPolicy('quotes'),
  ],
).enableRLS();

export const quoteLines = pgTable(
  'quote_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id),
    // The unit the line was quoted in: later changes to the product's unit do not reach it.
    uomId: uuid('uom_id')
      .notNull()
      .references(() => unitsOfMeasure.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    subtotal: integer('subtotal').notNull(),
    // Copied from the product when the line is quoted (0 when exempt); later changes to the
    // product's rate do not reach it.
    taxRate: numeric('tax_rate', { mode: 'number', precision: 6, scale: 5 }).notNull(),
    taxAmount: integer('tax_amount').notNull(),
    // The product's periodicity when the line was quoted, and the first day of the period it bills.
    periodType: text('period_type').$type<BillingPeriod>(),
    periodStart: date('period_start', { mode: 'string' }),
    sortOrder: integer('sort_order').default(0).notNull(),
  },
  (t) => [
    check('quote_lines_period_check', sql`(period_type IS NULL) = (period_start IS NULL)`),
    index('quote_lines_tenant_idx').on(t.tenantId),
    index('quote_lines_tenant_uom_idx').on(t.tenantId, t.uomId),
    tenantIsolationPolicy('quote_lines'),
  ],
).enableRLS();

export const quoteLineOptions = pgTable(
  'quote_line_options',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    quoteLineId: uuid('quote_line_id')
      .notNull()
      .references(() => quoteLines.id, { onDelete: 'cascade' }),
    optionId: uuid('option_id')
      .notNull()
      .references(() => options.id),
    optionGroupId: uuid('option_group_id')
      .notNull()
      .references(() => optionGroups.id),
  },
  (t) => [
    index('quote_line_options_tenant_idx').on(t.tenantId),
    tenantIsolationPolicy('quote_line_options'),
  ],
).enableRLS();

export const quoteStageHistory = pgTable(
  'quote_stage_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    fromStageId: integer('from_stage_id').references(() => quoteStages.id),
    toStageId: integer('to_stage_id')
      .notNull()
      .references(() => quoteStages.id),
    changedById: text('changed_by_id').references(() => user.id, { onDelete: 'set null' }),
    changedAt: timestamp('changed_at').defaultNow().notNull(),
  },
  (t) => [
    index('quote_stage_history_tenant_idx').on(t.tenantId),
    tenantIsolationPolicy('quote_stage_history'),
  ],
).enableRLS();

export const quoteAssignmentHistory = pgTable(
  'quote_assignment_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    quoteId: uuid('quote_id')
      .notNull()
      .references(() => quotes.id, { onDelete: 'cascade' }),
    fromUserId: text('from_user_id').references(() => user.id, { onDelete: 'set null' }),
    toUserId: text('to_user_id').references(() => user.id, { onDelete: 'set null' }),
    changedById: text('changed_by_id').references(() => user.id, { onDelete: 'set null' }),
    changedAt: timestamp('changed_at').defaultNow().notNull(),
  },
  (t) => [
    index('quote_assignment_history_tenant_idx').on(t.tenantId),
    tenantIsolationPolicy('quote_assignment_history'),
  ],
).enableRLS();
