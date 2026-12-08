import { DEFAULT_BRAND_LOCALE, type BrandLocale } from '@repo/schemas';
import { sql } from 'drizzle-orm';
import { check, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { organization } from './auth';
import { tenantIsolationPolicy } from '../rls/policy';

// Look of an organization's documents, edited by the organization and by the platform console. A
// missing row or a null column means the PDF service default applies.
export const tenantBranding = pgTable(
  'tenant_branding',
  {
    tenantId: text('tenant_id')
      .primaryKey()
      .references(() => organization.id),
    logoUrl: text('logo_url'),
    logoKey: text('logo_key'),
    colorPrimary: text('color_primary'),
    colorOnPrimary: text('color_on_primary'),
    colorTableRowBand: text('color_table_row_band'),
    colorMutedText: text('color_muted_text'),
    title: text('title'),
    displayName: text('display_name'),
    email: text('email'),
    phone: text('phone'),
    address: text('address'),
    legalName: text('legal_name'),
    taxId: text('tax_id'),
    social: text('social'),
    footerTitle: text('footer_title'),
    footerSubtitle: text('footer_subtitle'),
    footerContact: jsonb('footer_contact').$type<string[]>().default([]).notNull(),
    locale: text('locale').$type<BrandLocale>().default(DEFAULT_BRAND_LOCALE).notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  () => [
    check('tenant_branding_logo_check', sql`(logo_url IS NULL) = (logo_key IS NULL)`),
    check('tenant_branding_locale_check', sql`locale IN ('es', 'en')`),
    tenantIsolationPolicy('tenant_branding'),
  ],
).enableRLS();
