import type { AppLocale, TimeFormat, UpdateUserPreferencesInput } from '@repo/schemas';
import type {
  QuoteStageColor,
  QuoteStageId,
  UpdateQuoteDefaultsInput,
  UpdateQuoteStagesInput,
  UpdateTaxPreferencesInput,
} from '@repo/schemas';
import { fromPercent, toDisplayPercent, toPercent } from '@/lib/utils/percent';
import { SETTINGS_PAGES, type SettingsPageKey } from './contants';
import type { Config } from './types';

export interface DefaultTaxFormValues {
  defaultTaxRatePercent: number;
}

export const toDefaultTaxFormValues = (config: Config): DefaultTaxFormValues => ({
  defaultTaxRatePercent: toDisplayPercent(config.appSettings.defaultTaxRate),
});

// The rate is stored with 5 decimals; dividing by 100 can leave float noise past them.
export const toDefaultTaxUpdateInput = (
  values: DefaultTaxFormValues,
): UpdateTaxPreferencesInput => ({
  defaultTaxRate: Math.round(fromPercent(values.defaultTaxRatePercent) * 100000) / 100000,
});

export interface QuoteDefaultsFormValues {
  requireDeposit: boolean;
  depositRatePercent: number;
  quoteValidityMonths: number;
  quoteSeqStart: number;
  currency: string;
  optionsSelectionDeadlineDays: number;
}

export function toQuoteDefaultsFormValues(config: Config): QuoteDefaultsFormValues {
  return {
    requireDeposit: config.appSettings.requireDeposit,
    depositRatePercent: toPercent(config.appSettings.depositRate),
    quoteValidityMonths: config.appSettings.quoteValidityMonths,
    quoteSeqStart: Math.max(config.appSettings.quoteSeqStart, config.lastUsedSeq + 1),
    currency: config.appSettings.currency,
    optionsSelectionDeadlineDays: config.appSettings.optionsSelectionDeadlineDays,
  };
}

export function toQuoteDefaultsUpdateInput(
  values: QuoteDefaultsFormValues,
): UpdateQuoteDefaultsInput {
  return {
    requireDeposit: values.requireDeposit,
    depositRate: fromPercent(values.depositRatePercent),
    quoteValidityMonths: values.quoteValidityMonths,
    quoteSeqStart: values.quoteSeqStart,
    currency: values.currency,
    optionsSelectionDeadlineDays: values.optionsSelectionDeadlineDays,
  };
}

export interface QuoteStagesFormValues {
  quoteStages: { id: QuoteStageId; label: string; color: QuoteStageColor; description?: string }[];
}

export function toQuoteStagesFormValues(config: Config): QuoteStagesFormValues {
  return {
    quoteStages: config.quoteStages.map((s) => ({
      id: s.id as QuoteStageId,
      label: s.label,
      color: s.color as QuoteStageColor,
      description: s.description ?? undefined,
    })),
  };
}

export function toQuoteStagesUpdateInput(values: QuoteStagesFormValues): UpdateQuoteStagesInput {
  return values.quoteStages.map((s) => ({
    id: s.id,
    label: s.label,
    color: s.color,
    description: s.description,
  }));
}

/** Form submits only rendered fields; this restores the stored value of hidden ones. */
export const withStoredValues = <T extends object>(stored: T, submitted: T): T => ({
  ...stored,
  ...submitted,
});

export interface SettingsSectionGateInput {
  quotesActive: boolean;
  canTaxRates: boolean;
  canQuoteDefaults: boolean;
  canQuoteStages: boolean;
  canLocationSettings: boolean;
  canCatalogPreferences: boolean;
  canQuotePdfTemplate: boolean;
  canOrganizationProfile: boolean;
}

// The quote-related cards disappear without the `quotes` module, so a section is shown only while
// at least one of its cards still is. The preferences section keeps the catalog card either way.
export function visibleSettingsSections(input: SettingsSectionGateInput) {
  return {
    general:
      input.canTaxRates ||
      (input.quotesActive &&
        (input.canQuoteDefaults || input.canQuoteStages || input.canLocationSettings)),
    preferences: input.canCatalogPreferences,
    quotePdfTemplate: input.quotesActive && input.canQuotePdfTemplate,
    organizationProfile: input.canOrganizationProfile,
  };
}

// The config and preference queries are tenant-scoped: fired without an active organization they
// fail with a tenant error, which the app answers by sending the user to the organization picker.
export const shouldLoadTenantSettings = ({
  hasSession,
  tenantResolved,
  hasActiveTenant,
}: {
  hasSession: boolean;
  tenantResolved: boolean;
  hasActiveTenant: boolean;
}): boolean => hasSession && tenantResolved && hasActiveTenant;

export async function changePreferences(
  change: { locale?: AppLocale; timeFormat?: TimeFormat },
  {
    currentLocale,
    save,
    applyLocale,
    applyTimeFormat,
  }: {
    currentLocale: AppLocale;
    // Absent when there is no organization to save the preference under.
    save?: (change: UpdateUserPreferencesInput) => Promise<unknown>;
    applyLocale: (locale: AppLocale) => Promise<unknown>;
    applyTimeFormat: (timeFormat: TimeFormat) => void;
  },
) {
  await save?.(change);
  if (change.timeFormat) applyTimeFormat(change.timeFormat);
  if (change.locale && change.locale !== currentLocale) await applyLocale(change.locale);
}

// Longest paths first so a nested route never loses to a shorter prefix.
const PAGE_ENTRIES = (Object.entries(SETTINGS_PAGES) as [SettingsPageKey, string][]).sort(
  (a, b) => b[1].length - a[1].length,
);

export const settingsKeyFromPathname = (pathname: string): SettingsPageKey | undefined =>
  PAGE_ENTRIES.find(([, href]) => pathname === href || pathname.startsWith(`${href}/`))?.[0];

// Support is a full-screen page of its own, so the main sidebar stays for it.
export const usesSettingsSidebar = (pathname: string): boolean => {
  if (pathname === '/admin/settings') return true;
  const key = settingsKeyFromPathname(pathname);
  return key !== undefined && key !== 'support';
};
