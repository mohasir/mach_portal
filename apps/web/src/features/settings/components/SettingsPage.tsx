'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import type { SectionMenuItem } from '@/components/shared/SectionMenu';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { useCan } from '@/lib/auth/useCan';
import { useFeature } from '@/lib/auth/useFeature';
import { NAV_ITEMS } from '@/lib/navigation/constants/items';
import { SETTINGS_PAGES, type SettingsPageKey } from '../contants';
import { visibleSettingsSections } from '../helpers';
import { useLayoutStore } from '@/lib/stores/layout.store';
import { SettingsPageDesktop } from './SettingsPageDesktop';
import { SettingsPageMobile } from './SettingsPageMobile';

export type SettingsSection =
  | 'profile'
  | 'userPreferences'
  | 'security'
  | 'organizationBranding'
  | 'organizationDocument'
  | 'general'
  | 'preferences'
  | 'quotePdfTemplate'
  | 'permissions'
  | SettingsPageKey
  | 'about';
export type MobileSettingsSection = Exclude<SettingsSection, 'profile'> | 'profileEdit';

export function SettingsPage() {
  const { t } = useTranslation('settings');
  const router = useRouter();
  const can = useCan();
  const quotesActive = useFeature('quotes');
  const isDesktop = useIsDesktop();
  const [section, setSection] = useState<SettingsSection>('profile');
  const [mobileSection, setMobileSection] = useState<MobileSettingsSection | null>(null);
  const setFillViewport = useLayoutStore((s) => s.setFillViewport);

  const isPage = (key: string): key is SettingsPageKey => key in SETTINGS_PAGES;
  const selectSection = (key: SettingsSection) =>
    isPage(key) ? router.push(SETTINGS_PAGES[key]) : setSection(key);
  const selectMobileSection = (key: MobileSettingsSection) =>
    isPage(key) ? router.push(SETTINGS_PAGES[key]) : setMobileSection(key);

  // The "about" section pins its copyright block to the bottom of the screen
  // (see AboutSettingsForm) instead of following normal document flow.
  useEffect(() => {
    setFillViewport(section === 'about' || mobileSection === 'about');
    return () => setFillViewport(false);
  }, [section, mobileSection, setFillViewport]);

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

  const menuItems: SectionMenuItem[] = [
    { key: 'profile', label: t('profile.title'), group: t('groups.account') },
    { key: 'userPreferences', label: t('userPreferences.title'), group: t('groups.account') },
    { key: 'security', label: t('security.title'), group: t('groups.account') },
    ...(can(NAV_ITEMS.USERS.guard!)
      ? [{ key: 'users', label: t('access.users'), group: t('groups.access') }]
      : []),
    ...(can(NAV_ITEMS.ROLES.guard!)
      ? [{ key: 'roles', label: t('access.roles'), group: t('groups.access') }]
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
      ? [{ key: 'general', label: t('general.title'), group: t('groups.system') }]
      : []),
    ...(canViewPreferences
      ? [{ key: 'preferences', label: t('preferences.title'), group: t('groups.system') }]
      : []),
    ...(canViewQuotePdfTemplate
      ? [
          {
            key: 'quotePdfTemplate',
            label: t('quotePdfTemplate.title'),
            group: t('groups.system'),
          },
        ]
      : []),
    { key: 'support', label: t('support.title'), group: t('groups.about') },
    { key: 'about', label: t('about.title'), group: t('groups.about') },
  ];

  if (!isDesktop) {
    return (
      <SettingsPageMobile
        menuItems={menuItems}
        section={mobileSection}
        onSelectSection={selectMobileSection}
        onBack={() => setMobileSection(null)}
      />
    );
  }

  return (
    <SettingsPageDesktop menuItems={menuItems} section={section} onSelectSection={selectSection} />
  );
}
