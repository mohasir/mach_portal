import type { BrandLocale } from '@repo/schemas';

export interface QuotePdfEventInfo {
  date?: string;
  type?: string;
  time?: string;
  location?: string;
}

export interface QuotePdfDetailBlock {
  title: string;
  options: string[];
  emoji?: string;
}

export interface QuotePdfServiceInfo {
  label: string;
  duration: string;
}

export interface QuotePdfItem {
  sku?: string;
  description: string;
  quantity: number;
  total: number;
  details?: QuotePdfDetailBlock[];
}

export interface PdfSummaryRow {
  label: string;
  amount: number;
}

// The PDF service prints these rows as they come and never adds anything up.
export interface PdfSummary {
  rows?: PdfSummaryRow[];
  total: { label?: string; amount: number };
}

export interface QuotePdfBrand {
  logo_url?: string;
  colors?: {
    primary?: string;
    on_primary?: string;
    muted_text?: string;
  };
  title?: string;
}

export interface QuotePdfFooter {
  title?: string;
  subtitle?: string;
  contact?: string[];
}

export interface QuotePdfClient {
  name: string;
  document_number?: string;
  address?: string;
  phone?: string;
  email?: string;
}

export interface QuotePdfOrganization {
  name: string;
  legal_name?: string;
  tax_id?: string;
  address?: string;
  email?: string;
  phone?: string;
  social?: string;
}

export interface QuotePdfRequest {
  template: 'quote';
  tenant_id: string;
  brand?: QuotePdfBrand;
  organization: QuotePdfOrganization;
  footer?: QuotePdfFooter;
  locale: BrandLocale;
  currency: string;
  // YYYY-MM-DD
  issue_date: string;
  summary: PdfSummary;
  document_number: string;
  client: QuotePdfClient;
  event?: QuotePdfEventInfo;
  services?: QuotePdfServiceInfo[];
  items: QuotePdfItem[];
  terms_and_conditions?: string[];
  validity_note?: string;
  dietary_note?: string;
  additional_notes?: string;
}

export interface InvoicePdfItem {
  description: string;
  quantity: number;
  total: number;
}

export interface InvoicePdfPaymentInstructions {
  name: string;
  details?: string[];
}

export interface InvoicePdfSignature {
  url: string;
  name?: string;
  title?: string;
}

export interface InvoicePdfRequest {
  template: 'invoice';
  tenant_id: string;
  brand?: QuotePdfBrand;
  organization: QuotePdfOrganization;
  footer?: QuotePdfFooter;
  locale: BrandLocale;
  currency: string;
  // YYYY-MM-DD
  issue_date: string;
  summary: PdfSummary;
  document_number: string;
  client: QuotePdfClient;
  items: InvoicePdfItem[];
  payment_instructions?: InvoicePdfPaymentInstructions;
  notes?: string;
  signature?: InvoicePdfSignature;
}

export interface QuotePdfResponse {
  url: string;
  key: string;
}
