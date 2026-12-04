import { CLIENT_DOCUMENT_TYPES, CLIENT_GENDERS, CLIENT_TYPES, PHONE_TYPES } from '@repo/schemas';
import { sql } from 'drizzle-orm';
import { check, date, index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { tenantId } from './tenantColumn';
import { tenantIsolationPolicy } from '../rls/policy';

export const clientTypeEnum = pgEnum('client_type', CLIENT_TYPES);
export const clientDocumentTypeEnum = pgEnum('client_document_type', CLIENT_DOCUMENT_TYPES);
export const clientGenderEnum = pgEnum('client_gender', CLIENT_GENDERS);
export const phoneTypeEnum = pgEnum('phone_type', PHONE_TYPES);

export const clients = pgTable(
  'clients',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    clientType: clientTypeEnum('client_type').default('natural').notNull(),
    // The business name for a legal client.
    name: text('name').notNull(),
    lastName: text('last_name'),
    fullName: text('full_name')
      .generatedAlwaysAs(sql`"name" || coalesce(' ' || "last_name", '')`)
      .notNull(),
    documentType: clientDocumentTypeEnum('document_type'),
    documentNumber: text('document_number'),
    birthDate: date('birth_date', { mode: 'string' }),
    gender: clientGenderEnum('gender'),
    phoneType: phoneTypeEnum('phone_type'),
    phone: text('phone'),
    email: text('email'),
    address: text('address'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (t) => [
    index('clients_tenant_idx').on(t.tenantId),
    check(
      'clients_legal_fields_check',
      sql`client_type = 'natural' OR (last_name IS NULL AND birth_date IS NULL AND gender IS NULL)`,
    ),
    check(
      'clients_document_type_check',
      sql`document_type IS NULL OR (client_type = 'legal') = (document_type = 'tax_id')`,
    ),
    tenantIsolationPolicy('clients'),
  ],
).enableRLS();
