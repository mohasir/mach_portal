'use client';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/shared/PageHeader';
import { OrganizationBrandingSection } from '@/features/settings/components/OrganizationProfileSections';
import { SettingsMenuMobile } from '@/features/settings/components/SettingsMenuMobile';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { ORGANIZATION_PAGES, type OrganizationPageKey } from '../contants';
import { useOrganizationMenu } from '../hooks/useOrganizationMenu';
import { ORGANIZATION_SECTION_ICONS } from '../sectionIcons';

/** /admin/organization opens General; on mobile, where there is no sidebar, the other sections are listed under it. */
export function OrganizationHomePage() {
  const { t } = useTranslation('settings');
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const menuItems = useOrganizationMenu();

  if (isDesktop) return <OrganizationBrandingSection />;

  const others = menuItems
    .filter((item) => item.key !== 'general')
    .map((item) => ({ ...item, icon: ORGANIZATION_SECTION_ICONS[item.key] }));

  return (
    <div className="flex flex-col gap-6 px-2 py-4">
      <PageHeader title={t('organizationSettings.title')} backHref="/admin/options" />
      <OrganizationBrandingSection />
      <SettingsMenuMobile
        title={t('organizationSettings.title')}
        items={others}
        onSelect={(key) => router.push(ORGANIZATION_PAGES[key as OrganizationPageKey])}
      />
    </div>
  );
}
