import { formatPhone } from '@repo/geo';
import {
  BRAND_TEXT_MAX,
  describeWithPeriod,
  isCatalogItemOffered,
  summarizeLineTaxes,
  type BrandLocale,
  type QuotePdfTemplateContent,
} from '@repo/schemas';
import type {
  QuotePdfBrand,
  QuotePdfClient,
  QuotePdfDetailBlock,
  PdfSummary,
  PdfSummaryRow,
  QuotePdfFooter,
  QuotePdfItem,
  QuotePdfOrganization,
  QuotePdfRequest,
} from '../../lib/pdfService/types';
import { dateInBusinessTimezone } from '../../lib/utils/date';
import type { ProductWithGroups } from '../products/products.resource';
import { formatQuotePlace } from './quotes.location';
import type { QuotePdfContext } from './quotes.pdfContext';
import { QUOTE_PDF_LABELS } from './quotes.pdfLabels';
import type { QuoteChargeDetail, QuoteDetailRow, QuoteLineDetail } from './quotes.resource';

function formatGroupTitle(
  group: ProductWithGroups['optionGroups'][number],
  locale: BrandLocale,
): string {
  const labels = QUOTE_PDF_LABELS[locale];
  if (group.selectionType === 'included') return `${group.label} (${labels.included})`;
  return group.maxSelect != null
    ? `${group.label} (${labels.chooseAny(group.maxSelect)})`
    : group.label;
}

// The quote PDF is a sales document, not a record of what was actually picked — a
// line's options may still be unresolved at quote time (chosen later, at the event) or
// already resolved, but either way the client sees the product's full menu, not just
// whatever happens to be selected internally.
function buildItemDetails(
  product: ProductWithGroups,
  locale: BrandLocale,
  quoteCreatedAt: Date,
): QuotePdfDetailBlock[] {
  const offered = (item: { isActive: boolean; deletedAt: Date | null }) =>
    isCatalogItemOffered(item, quoteCreatedAt);
  return product.optionGroups.filter(offered).flatMap((group) => {
    const block = {
      title: formatGroupTitle(group, locale),
      options: group.options.filter(offered).map((o) => o.name),
    };
    return block.options.length > 0 ? [block] : [];
  });
}

function buildItems(
  lines: QuoteLineDetail[],
  catalog: ProductWithGroups[],
  locale: BrandLocale,
  quoteCreatedAt: Date,
): QuotePdfItem[] {
  return lines.flatMap((line) => {
    const product = catalog.find((p) => p.id === line.productId);
    if (!product) return [];
    return [
      {
        sku: product.id,
        description: describeWithPeriod(
          product.name,
          line.periodType && line.periodStart
            ? { type: line.periodType, start: line.periodStart }
            : null,
          locale,
        ),
        quantity: line.quantity,
        total: line.subtotal / 100,
        details: buildItemDetails(product, locale, quoteCreatedAt),
      },
    ];
  });
}

export const percentLabel = (rate: number) => `${Math.round(rate * 10000) / 100}%`;

// The PDF service prints exactly the rows it receives, so they must add up to the total here.
const SUMMARY_ROWS_MAX = 10;

export interface SummaryEntry {
  label: string;
  cents: number;
}

export function buildSummary(
  entries: SummaryEntry[],
  itemsCents: number,
  totalCents: number,
  locale: BrandLocale,
): PdfSummary {
  const labels = QUOTE_PDF_LABELS[locale];
  const all = entries.length > 0 ? [{ label: labels.subtotal, cents: itemsCents }, ...entries] : [];
  const kept =
    all.length > SUMMARY_ROWS_MAX
      ? [
          ...all.slice(0, SUMMARY_ROWS_MAX - 1),
          {
            label: labels.other,
            cents: all.slice(SUMMARY_ROWS_MAX - 1).reduce((sum, e) => sum + e.cents, 0),
          },
        ]
      : all;
  const rows: PdfSummaryRow[] = kept.map((e) => ({
    label: fit(e.label, 60),
    amount: e.cents / 100,
  }));
  return { ...(rows.length > 0 && { rows }), total: { amount: totalCents / 100 } };
}

function buildSummaryEntries(
  quoteRow: QuoteDetailRow,
  lines: QuoteLineDetail[],
  charges: QuoteChargeDetail[],
  locale: BrandLocale,
): SummaryEntry[] {
  const labels = QUOTE_PDF_LABELS[locale];
  const entries: SummaryEntry[] = [];

  if (quoteRow.discountAmount > 0) {
    entries.push({ label: labels.discount, cents: -quoteRow.discountAmount });
  }

  for (const { taxRate, taxAmount } of summarizeLineTaxes(lines, quoteRow.taxAmount)) {
    if (taxRate === null) {
      if (taxAmount !== 0) entries.push({ label: labels.tax, cents: taxAmount });
      continue;
    }
    if (taxAmount <= 0) continue;
    entries.push({ label: `${labels.tax} (${percentLabel(taxRate)})`, cents: taxAmount });
  }

  for (const charge of charges) {
    if (charge.amount <= 0) continue;
    const label =
      charge.kind === 'percent' ? `${charge.name} (${percentLabel(charge.value)})` : charge.name;
    entries.push({ label, cents: charge.amount });
  }

  if (quoteRow.depositAmount > 0) {
    entries.push({
      label: `${labels.deposit} (${percentLabel(quoteRow.depositRate)})`,
      cents: quoteRow.depositAmount,
    });
  }

  return entries;
}

// Only configured values travel: the PDF service rejects blank ones and has its own defaults.
export const configured = <T extends Record<string, unknown>>(values: T) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => Boolean(value))) as {
    [K in keyof T]?: NonNullable<T[K]>;
  };

export function buildBrand({
  branding,
}: Pick<QuotePdfContext, 'branding'>): QuotePdfBrand | undefined {
  const colors = configured({
    primary: branding.colorPrimary,
    on_primary: branding.colorOnPrimary,
    muted_text: branding.colorMutedText,
  });
  const brand = configured({
    logo_url: branding.logoUrl,
    colors: Object.keys(colors).length ? colors : undefined,
    title: branding.title,
  });
  return Object.keys(brand).length ? brand : undefined;
}

// Cuts by code point, so a character outside the BMP is never split in half.
export const fit = (value: string, max = BRAND_TEXT_MAX) =>
  Array.from(value).slice(0, max).join('');

function buildClient({ client }: QuotePdfContext): QuotePdfClient {
  const details = configured({
    document_number: client.documentNumber,
    address: client.address,
    phone: client.phone && formatPhone(client.phone),
    email: client.email,
  });
  return {
    name: fit(client.name),
    ...Object.fromEntries(Object.entries(details).map(([key, value]) => [key, fit(value!)])),
  };
}

export function buildOrganization({
  branding,
  organizationName,
}: Pick<QuotePdfContext, 'branding' | 'organizationName'>): QuotePdfOrganization {
  return {
    name: fit(branding.displayName ?? organizationName),
    ...configured({
      legal_name: branding.legalName,
      tax_id: branding.taxId,
      address: branding.address,
      email: branding.email,
      phone: branding.phone && formatPhone(branding.phone),
      social: branding.social,
    }),
  };
}

export function buildFooter({
  branding,
}: Pick<QuotePdfContext, 'branding'>): QuotePdfFooter | undefined {
  const footer = configured({
    title: branding.footerTitle,
    subtitle: branding.footerSubtitle,
    contact: branding.footerContact.length ? branding.footerContact : undefined,
  });
  return Object.keys(footer).length ? footer : undefined;
}

export function buildQuotePdfPayload(
  quoteRow: QuoteDetailRow,
  lines: QuoteLineDetail[],
  charges: QuoteChargeDetail[],
  catalog: ProductWithGroups[],
  template: QuotePdfTemplateContent | undefined,
  context: QuotePdfContext,
): QuotePdfRequest {
  const { locale } = context.branding;
  const brand = buildBrand(context);
  const footer = buildFooter(context);
  const items = buildItems(lines, catalog, locale, quoteRow.createdAt);
  const location = formatQuotePlace(quoteRow);
  const schedule = context.eventsActive
    ? {
        date: quoteRow.eventDate ?? undefined,
        type: quoteRow.eventTypeName ?? undefined,
        time: quoteRow.eventTime ?? undefined,
      }
    : {};
  const hasEventInfo = Boolean(Object.values(schedule).some(Boolean) || location);

  return {
    template: 'quote',
    tenant_id: context.tenantId,
    ...(brand && { brand }),
    organization: buildOrganization(context),
    ...(footer && { footer }),
    locale,
    currency: context.currency,
    issue_date: dateInBusinessTimezone(quoteRow.createdAt),
    summary: buildSummary(
      buildSummaryEntries(quoteRow, lines, charges, locale),
      items.reduce((sum, item) => sum + Math.round(item.total * 100), 0),
      quoteRow.total,
      locale,
    ),
    document_number: quoteRow.number,
    client: buildClient(context),
    event: hasEventInfo ? { ...schedule, location } : undefined,
    services: template?.services.length ? template.services : undefined,
    items,
    terms_and_conditions: template?.termsAndConditions.length
      ? template.termsAndConditions
      : undefined,
    validity_note: template?.validityNote,
    dietary_note: template?.dietaryNote,
    additional_notes: quoteRow.clientNotes ?? undefined,
  };
}
