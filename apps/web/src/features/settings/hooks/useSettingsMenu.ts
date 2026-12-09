'use client';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import type { SectionMenuItem } from '@/components/shared/SectionMenu';
import { useCan } from '@/lib/auth/useCan';
import { useFeature } from '@/lib/auth/useFeature';
import { NAV_ITEMS } from '@/lib/navigation/constants/items';
import { visibleSettingsSections } from '../helpers';
import type { SettingsPageKey } from '../contants';

export interface SettingsMenuItem extends SectionMenuItem {
  key: SettingsPageKey;
}

/** The settings entries the active role may open, grouped for the side menu. */
export function useSettingsMenu(): SettingsMenuItem[] {
  const { t } = useTranslation('settings');
  const can = useCan();
  const quotesActive = useFeature('quotes');

  const {
    general: canViewGeneral,
    preferences: canViewPreferences,
    quotePdfTemplate: canViewQuotePdfTemplate,
    organizationProfile: canViewOrganizationProfile,
  } = visibleSettingsSections({
    quotesActive,
    canTaxRates: can({ [RESOURCES.TAX_RATES]: [ACTIONS.VIEW] }),
    canQuoteDefaults: can({ [RESOURCES.QUOTE_DEFAULTS]: [ACTIONS.VIEW] }),
    canQuoteStages: can({ [RESOURCES.QUOTE_STAGES]: [ACTIONS.VIEW] }),
    canLocationSettings: can({ [RESOURCES.LOCATION_SETTINGS]: [ACTIONS.VIEW] }),
    canCatalogPreferences: can({ [RESOURCES.CATALOG_PREFERENCES]: [ACTIONS.VIEW] }),
    canQuotePdfTemplate: can({ [RESOURCES.QUOTE_PDF_TEMPLATE]: [ACTIONS.VIEW] }),
    canOrganizationProfile: can({ [RESOURCES.ORGANIZATION_PROFILE]: [ACTIONS.VIEW] }),
  });

  return [
    { key: 'profile', label: t('profile.title'), group: t('groups.account') },
    { key: 'userPreferences', label: t('userPreferences.title'), group: t('groups.account') },
    { key: 'security', label: t('security.title'), group: t('groups.account') },
    ...(can(NAV_ITEMS.USERS.guard!)
      ? [{ key: 'members' as const, label: t('access.users'), group: t('groups.access') }]
      : []),
    ...(can(NAV_ITEMS.ROLES.guard!)
      ? [{ key: 'roles' as const, label: t('access.roles'), group: t('groups.access') }]
      : []),
    { key: 'permissions', label: t('permissions.title'), group: t('groups.access') },
    ...(canViewOrganizationProfile
      ? (['organizationBranding', 'organizationDocument'] as const).map((key) => ({
          key,
          label: t(`${key}.title`),
          group: t('groups.organization'),
        }))
      : []),
    ...(canViewGeneral
      ? [{ key: 'general' as const, label: t('general.title'), group: t('groups.system') }]
      : []),
    ...(canViewPreferences
      ? [{ key: 'preferences' as const, label: t('preferences.title'), group: t('groups.system') }]
      : []),
    ...(canViewQuotePdfTemplate
      ? [
          {
            key: 'quotePdfTemplate' as const,
            label: t('quotePdfTemplate.title'),
            group: t('groups.system'),
          },
        ]
      : []),
    { key: 'support', label: t('support.title'), group: t('groups.about') },
    { key: 'about', label: t('about.title'), group: t('groups.about') },
  ];
}
