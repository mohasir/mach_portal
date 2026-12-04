import type { BrandLocale } from '@repo/schemas';

// Texts the API writes into the PDF; the fixed labels of the document belong to the PDF service.
export const QUOTE_PDF_LABELS: Record<
  BrandLocale,
  {
    discount: string;
    tax: string;
    included: string;
    chooseAny: (max: number) => string;
  }
> = {
  en: {
    discount: 'Discount',
    tax: 'Tax',
    included: 'Included',
    chooseAny: (max) => `Choose any ${max}`,
  },
  es: {
    discount: 'Descuento',
    tax: 'Impuesto',
    included: 'Incluido',
    chooseAny: (max) => `Elige hasta ${max}`,
  },
};
