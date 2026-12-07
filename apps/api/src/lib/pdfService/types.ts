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

export interface QuotePdfSummaryRow {
  label: string;
  amount: number;
}

// The PDF service prints these rows as they come and never adds anything up.
export interface QuotePdfSummary {
  rows?: QuotePdfSummaryRow[];
  total: { label?: string; amount: number };
}

export interface QuotePdfBrand {
  logo_url?: string;
  colors: {
    primary: string;
    on_primary: string;
    muted_text: string;
  };
  title: string;
}

export interface QuotePdfOrganization {
  name: string;
}

export interface QuotePdfFooter {
  title: string;
  subtitle: string;
}

export interface QuotePdfRequest {
  template: 'quote';
  tenant_id: string;
  brand: QuotePdfBrand;
  organization: QuotePdfOrganization;
  footer: QuotePdfFooter;
  locale: 'en';
  currency: 'USD';
  document_number: string;
  client: { name: string };
  event?: QuotePdfEventInfo;
  services?: QuotePdfServiceInfo[];
  items: QuotePdfItem[];
  summary: QuotePdfSummary;
  terms_and_conditions?: string[];
  validity_note?: string;
  dietary_note?: string;
  additional_notes?: string;
}

export interface QuotePdfResponse {
  url: string;
  key: string;
}
