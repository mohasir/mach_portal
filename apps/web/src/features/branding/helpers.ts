import type { BrandLocale, UpdateBrandingSectionInput } from '@repo/schemas';
import type { BrandingData } from './types';

const IDENTITY_TEXT_FIELDS = [
  'displayName',
  'email',
  'phone',
  'address',
  'legalName',
  'taxId',
  'social',
] as const;

const DOCUMENT_TEXT_FIELDS = [
  'colorPrimary',
  'colorOnPrimary',
  'colorTableRowBand',
  'colorMutedText',
  'title',
  'footerTitle',
  'footerSubtitle',
] as const;

export const NAME_FIELDS = ['displayName'] as const;
export const LEGAL_FIELDS = ['legalName', 'taxId', 'address', 'email', 'phone', 'social'] as const;
export const IDENTITY_FIELDS = IDENTITY_TEXT_FIELDS;
export const DOCUMENT_FIELDS = [...DOCUMENT_TEXT_FIELDS, 'locale', 'footerContact'] as const;

const TEXT_FIELDS = [...IDENTITY_TEXT_FIELDS, ...DOCUMENT_TEXT_FIELDS] as const;

type TextField = (typeof TEXT_FIELDS)[number];
type SectionField = (typeof IDENTITY_FIELDS)[number] | (typeof DOCUMENT_FIELDS)[number];

export type BrandingFormValues = Partial<Record<TextField, string>> & {
  locale: BrandLocale;
  footerContact?: (string | undefined)[];
};

export function toBrandingFormValues(branding: BrandingData): BrandingFormValues {
  const fields = Object.fromEntries(
    TEXT_FIELDS.map((key) => [key, branding[key] ?? undefined]),
  ) as Partial<Record<TextField, string>>;
  return { ...fields, locale: branding.locale, footerContact: branding.footerContact };
}

/** Only the section's own fields, so saving it cannot overwrite what another form changed. */
export function toBrandingInput(
  values: Partial<BrandingFormValues>,
  section: readonly SectionField[],
): UpdateBrandingSectionInput {
  return Object.fromEntries(
    section.map((key) => {
      if (key === 'locale') return [key, values.locale];
      if (key === 'footerContact') {
        const contacts = (values.footerContact ?? []).map((item) => item?.trim() ?? '');
        return [key, contacts.filter(Boolean)];
      }
      return [key, values[key]?.trim() || null];
    }),
  ) as UpdateBrandingSectionInput;
}
