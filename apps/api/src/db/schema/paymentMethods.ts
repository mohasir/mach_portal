import { sql } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { PAYMENT_METHOD_TYPES, type PaymentMethodDetails } from '@repo/schemas';
import { tenantId } from './tenantColumn';
import { tenantIsolationPolicy } from '../rls/policy';

export const paymentMethodTypeEnum = pgEnum('payment_method_type', PAYMENT_METHOD_TYPES);

export const paymentMethods = pgTable(
  'payment_methods',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    type: paymentMethodTypeEnum('type').notNull(),
    name: text('name').notNull(),
    details: jsonb('details').$type<PaymentMethodDetails>().notNull(),
    notes: text('notes'),
    isActive: boolean('is_active').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    uniqueIndex('payment_methods_tenant_name_uidx').on(t.tenantId, sql`lower(${t.name})`),
    tenantIsolationPolicy('payment_methods'),
  ],
).enableRLS();
