import type { BrandLocale } from '@repo/schemas';

// Texts the API writes into the PDF; the fixed labels of the document belong to the PDF service.
export const QUOTE_PDF_LABELS: Record<
  BrandLocale,
  {
    subtotal: string;
    discount: string;
    tax: string;
    deposit: string;
    other: string;
    included: string;
    chooseAny: (max: number) => string;
  }
> = {
  en: {
    subtotal: 'Subtotal',
    discount: 'Discount',
    tax: 'Tax',
    deposit: 'Deposit',
    other: 'Other',
    included: 'Included',
    chooseAny: (max) => `Choose any ${max}`,
  },
  es: {
    subtotal: 'Subtotal',
    discount: 'Descuento',
    tax: 'Impuesto',
    deposit: 'Depósito',
    other: 'Otros',
    included: 'Incluido',
    chooseAny: (max) => `Elige hasta ${max}`,
  },
};
