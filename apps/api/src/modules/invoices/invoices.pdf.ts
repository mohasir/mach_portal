import { formatPhone } from '@repo/geo';
import {
  describeWithPeriod,
  PAYMENT_METHOD_FIELDS,
  summarizeLineTaxes,
  type BrandLocale,
  type PaymentMethodType,
} from '@repo/schemas';
import type {
  InvoicePdfPaymentInstructions,
  InvoicePdfRequest,
  InvoicePdfSignature,
  QuotePdfClient,
} from '../../lib/pdfService/types';
import { dateInBusinessTimezone } from '../../lib/utils/date';
import {
  buildBrand,
  buildFooter,
  buildOrganization,
  buildSummary,
  configured,
  fit,
  percentLabel,
  type SummaryEntry,
} from '../quotes/quotes.pdf';
import { QUOTE_PDF_LABELS } from '../quotes/quotes.pdfLabels';
import type { InvoicePdfContext } from './invoices.pdfContext';
import { PAYMENT_FIELD_LABELS } from './invoices.pdfLabels';
import type { InvoiceDetailRow, InvoiceLineRow } from './invoices.resource';

// Limits of the invoice template of the PDF service, counted in characters.
const INSTRUCTION_NAME_MAX = 60;
const INSTRUCTION_LINES_MAX = 8;
const INSTRUCTION_LINE_MAX = 320;
const NOTES_MAX = 1000;
const SIGNATURE_TEXT_MAX = 60;

const present = (value: string | null | undefined) => value?.trim() || undefined;

function buildClient(row: InvoiceDetailRow): QuotePdfClient {
  const details = configured({
    document_number: present(row.documentNumber),
    address: present(row.clientAddress),
    phone: present(row.clientPhone && formatPhone(row.clientPhone)),
    email: present(row.clientEmail),
  });
  return {
    name: fit(row.clientName),
    ...Object.fromEntries(Object.entries(details).map(([key, value]) => [key, fit(value!)])),
  };
}

function buildSummaryEntries(
  row: InvoiceDetailRow,
  lines: InvoiceLineRow[],
  locale: BrandLocale,
): SummaryEntry[] {
  const labels = QUOTE_PDF_LABELS[locale];
  const entries: SummaryEntry[] = [];

  if (row.discountAmount > 0) {
    entries.push({ label: labels.discount, cents: -row.discountAmount });
  }

  const productLines = lines
    .filter((l) => l.kind === 'line')
    .map((l) => ({ taxRate: l.taxRate ?? 0, taxAmount: l.taxAmount }));
  for (const { taxRate, taxAmount } of summarizeLineTaxes(productLines, row.taxAmount)) {
    if (taxRate === null) {
      if (taxAmount !== 0) entries.push({ label: labels.tax, cents: taxAmount });
      continue;
    }
    if (taxAmount <= 0) continue;
    entries.push({ label: `${labels.tax} (${percentLabel(taxRate)})`, cents: taxAmount });
  }

  for (const charge of lines.filter((l) => l.kind === 'charge')) {
    if (charge.amount > 0) entries.push({ label: charge.name, cents: charge.amount });
  }
  return entries;
}

// The details come back from jsonb in no particular order and under their field keys: the type
// decides which ones exist and in what order they are printed.
function buildPaymentInstructions(
  row: InvoiceDetailRow,
  locale: BrandLocale,
): InvoicePdfPaymentInstructions | undefined {
  const name = present(row.paymentMethodName);
  if (!name) return undefined;
  const fields = PAYMENT_METHOD_FIELDS[row.paymentMethodType as PaymentMethodType] ?? [];
  const labels = PAYMENT_FIELD_LABELS[locale];
  const details = fields
    .flatMap(({ key }) => {
      const value = present(row.paymentMethodDetails?.[key]);
      return value ? [fit(`${labels[key]}: ${value}`, INSTRUCTION_LINE_MAX)] : [];
    })
    .slice(0, INSTRUCTION_LINES_MAX);
  return { name: fit(name, INSTRUCTION_NAME_MAX), ...(details.length > 0 && { details }) };
}

function buildSignature({ signature }: InvoicePdfContext): InvoicePdfSignature | undefined {
  if (!signature) return undefined;
  const name = present(signature.name);
  const title = present(signature.title);
  return {
    url: signature.url,
    ...(name && { name: fit(name, SIGNATURE_TEXT_MAX) }),
    ...(title && { title: fit(title, SIGNATURE_TEXT_MAX) }),
  };
}

export function buildInvoicePdfPayload(
  row: InvoiceDetailRow,
  lines: InvoiceLineRow[],
  context: InvoicePdfContext,
): InvoicePdfRequest {
  const { locale } = context.branding;
  const brand = buildBrand(context);
  const footer = buildFooter(context);
  const instructions = buildPaymentInstructions(row, locale);
  const notes = present(context.notes);
  const signature = buildSignature(context);
  const items = lines.filter((l) => l.kind === 'line');

  return {
    template: 'invoice',
    tenant_id: context.tenantId,
    ...(brand && { brand }),
    organization: buildOrganization(context),
    ...(footer && { footer }),
    locale,
    currency: context.currency,
    issue_date: dateInBusinessTimezone(row.issuedAt),
    summary: buildSummary(
      buildSummaryEntries(row, lines, locale),
      items.reduce((sum, l) => sum + l.amount, 0),
      row.total,
      locale,
    ),
    document_number: row.number,
    client: buildClient(row),
    items: items.map((l) => ({
      description: describeWithPeriod(
        l.name,
        l.periodType && l.periodStart ? { type: l.periodType, start: l.periodStart } : null,
        locale,
      ),
      quantity: l.quantity ?? 1,
      total: l.amount / 100,
    })),
    ...(instructions && { payment_instructions: instructions }),
    ...(notes && { notes: fit(notes, NOTES_MAX) }),
    ...(signature && { signature }),
  };
}
