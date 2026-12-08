import { z } from 'zod';
import { hexColor } from './fields';

export const BRAND_LOCALES = ['es', 'en'] as const;
export type BrandLocale = (typeof BRAND_LOCALES)[number];
export const DEFAULT_BRAND_LOCALE: BrandLocale = 'es';

// Limits of the PDF service contract.
export const BRAND_TITLE_MAX = 60;
export const BRAND_TEXT_MAX = 120;
export const BRAND_FOOTER_LINE_MAX = 80;
export const BRAND_FOOTER_CONTACT_MAX = 6;

// Mirrors the PDF service defaults; only used to preview an unset color.
export const BRAND_DEFAULT_COLORS = {
  colorPrimary: '#1F2937',
  colorOnPrimary: '#FFFFFF',
  colorTableRowBand: '#F3F4F6',
  colorMutedText: '#787878',
} as const;

export const BRAND_LOGO_MAX_SIZE_BYTES = 2 * 1024 * 1024;
export const BRAND_LOGO_ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

const color = hexColor('branding:validation.colorInvalid').nullable();

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null)
    .nullable();

export const updateBrandingSchema = z.object({
  colorPrimary: color,
  colorOnPrimary: color,
  colorTableRowBand: color,
  colorMutedText: color,
  title: text(BRAND_TITLE_MAX),
  displayName: text(BRAND_TEXT_MAX),
  email: text(BRAND_TEXT_MAX),
  phone: text(BRAND_TEXT_MAX),
  address: text(BRAND_TEXT_MAX),
  legalName: text(BRAND_TEXT_MAX),
  taxId: text(BRAND_TEXT_MAX),
  social: text(BRAND_TEXT_MAX),
  footerTitle: text(BRAND_FOOTER_LINE_MAX),
  footerSubtitle: text(BRAND_FOOTER_LINE_MAX),
  footerContact: z
    .array(z.string().trim().max(BRAND_TEXT_MAX))
    .max(BRAND_FOOTER_CONTACT_MAX)
    .transform((items) => items.filter(Boolean)),
  locale: z.enum(BRAND_LOCALES),
});
export type UpdateBrandingInput = z.infer<typeof updateBrandingSchema>;

// Each form edits part of the record, so an absent field keeps its stored value.
export const updateBrandingSectionSchema = updateBrandingSchema.partial();
export type UpdateBrandingSectionInput = z.infer<typeof updateBrandingSectionSchema>;
