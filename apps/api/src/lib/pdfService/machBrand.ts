import type { QuotePdfBrand, QuotePdfFooter, QuotePdfOrganization } from './types';

export const MACH_TENANT_ID = 'mach';

export const MACH_ORGANIZATION: QuotePdfOrganization = { name: 'Mach Snack Bar & Drinks' };

export const MACH_FOOTER: QuotePdfFooter = {
  title: 'MAKE YOUR EVENT UNFORGETTABLE',
  subtitle: 'MACH BAR & DRINKS CORP.',
};

// The PDF service only accepts logos from hosts it allows, which differ per environment.
export const machBrand = (logoUrl: string | undefined): QuotePdfBrand => ({
  ...(logoUrl && { logo_url: logoUrl }),
  colors: {
    primary: '#91922A',
    on_primary: '#FFFFFF',
    table_row_band: '#F3F3F1',
    muted_text: '#787878',
  },
  title: 'SERVICE QUOTATION',
});
