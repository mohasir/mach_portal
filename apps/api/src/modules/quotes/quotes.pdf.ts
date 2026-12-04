import {
  BRAND_TEXT_MAX,
  summarizeLineTaxes,
  type BrandLocale,
  type QuotePdfTemplateContent,
} from '@repo/schemas';
import type {
  QuotePdfBrand,
  QuotePdfClient,
  QuotePdfDetailBlock,
  QuotePdfFee,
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
function buildItemDetails(product: ProductWithGroups, locale: BrandLocale): QuotePdfDetailBlock[] {
  return product.optionGroups
    .filter((group) => group.isActive)
    .flatMap((group) => {
      const block = {
        title: formatGroupTitle(group, locale),
        options: group.options.filter((o) => o.isActive).map((o) => o.name),
      };
      return block.options.length > 0 ? [block] : [];
    });
}

function buildItems(
  lines: QuoteLineDetail[],
  catalog: ProductWithGroups[],
  locale: BrandLocale,
): QuotePdfItem[] {
  return lines.flatMap((line) => {
    const product = catalog.find((p) => p.id === line.productId);
    if (!product) return [];
    return [
      {
        sku: product.id,
        description: product.name,
        quantity: line.quantity,
        total: line.subtotal / 100,
        details: buildItemDetails(product, locale),
      },
    ];
  });
}

const percentLabel = (rate: number) => `${Math.round(rate * 10000) / 100}%`;

function buildFees(
  quoteRow: QuoteDetailRow,
  lines: QuoteLineDetail[],
  charges: QuoteChargeDetail[],
  locale: BrandLocale,
): QuotePdfFee[] | undefined {
  const labels = QUOTE_PDF_LABELS[locale];
  const fees: QuotePdfFee[] = [];

  // Items are sent at their gross subtotal and the PDF service totals items plus fees.
  if (quoteRow.discountAmount > 0) {
    fees.push({
      description: labels.discount,
      amount: -quoteRow.discountAmount / 100,
    });
  }

  for (const { taxRate, taxAmount } of summarizeLineTaxes(lines, quoteRow.taxAmount)) {
    if (taxRate === null) {
      if (taxAmount !== 0) fees.push({ description: labels.tax, amount: taxAmount / 100 });
      continue;
    }
    if (taxAmount <= 0) continue;
    fees.push({ description: `${labels.tax} (${percentLabel(taxRate)})`, amount: taxAmount / 100 });
  }

  for (const charge of charges) {
    if (charge.amount <= 0) continue;
    const description =
      charge.kind === 'percent' ? `${charge.name} (${percentLabel(charge.value)})` : charge.name;
    fees.push({ description, amount: charge.amount / 100 });
  }

  return fees.length > 0 ? fees : undefined;
}

// Only configured values travel: the PDF service rejects blank ones and has its own defaults.
const configured = <T extends Record<string, unknown>>(values: T) =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => Boolean(value))) as {
    [K in keyof T]?: NonNullable<T[K]>;
  };

function buildBrand({ branding }: QuotePdfContext): QuotePdfBrand | undefined {
  const colors = configured({
    primary: branding.colorPrimary,
    on_primary: branding.colorOnPrimary,
    table_row_band: branding.colorTableRowBand,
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
const fit = (value: string) => Array.from(value).slice(0, BRAND_TEXT_MAX).join('');

function buildClient({ client }: QuotePdfContext): QuotePdfClient {
  const details = configured({
    document_number: client.documentNumber,
    address: client.address,
    phone: client.phone,
    email: client.email,
  });
  return {
    name: fit(client.name),
    ...Object.fromEntries(Object.entries(details).map(([key, value]) => [key, fit(value!)])),
  };
}

function buildOrganization({ branding, organizationName }: QuotePdfContext): QuotePdfOrganization {
  return {
    name: fit(branding.displayName ?? organizationName),
    ...configured({
      legal_name: branding.legalName,
      tax_id: branding.taxId,
      address: branding.address,
      email: branding.email,
      phone: branding.phone,
      social: branding.social,
    }),
  };
}

function buildFooter({ branding }: QuotePdfContext): QuotePdfFooter | undefined {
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
  const location = formatQuotePlace(quoteRow);
  const hasEventInfo = Boolean(
    quoteRow.eventDate ?? quoteRow.eventTypeName ?? quoteRow.eventTime ?? location,
  );

  return {
    template: 'quote',
    tenant_id: context.tenantId,
    ...(brand && { brand }),
    organization: buildOrganization(context),
    ...(footer && { footer }),
    locale,
    currency: context.currency,
    issue_date: dateInBusinessTimezone(quoteRow.createdAt),
    totals: { total: quoteRow.total / 100 },
    document_number: quoteRow.number,
    client: buildClient(context),
    event: hasEventInfo
      ? {
          date: quoteRow.eventDate ?? undefined,
          type: quoteRow.eventTypeName ?? undefined,
          time: quoteRow.eventTime ?? undefined,
          location,
        }
      : undefined,
    services: template?.services.length ? template.services : undefined,
    items: buildItems(lines, catalog, locale),
    fees: buildFees(quoteRow, lines, charges, locale),
    deposit: quoteRow.depositAmount / 100,
    terms_and_conditions: template?.termsAndConditions.length
      ? template.termsAndConditions
      : undefined,
    validity_note: template?.validityNote,
    dietary_note: template?.dietaryNote,
    additional_notes: quoteRow.clientNotes ?? undefined,
  };
}
