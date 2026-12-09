'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/shared/PageHeader';
import { LG_QUERY, useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { SETTINGS_PAGES, type SettingsPageKey } from '../contants';
import { SETTINGS_SECTION_ICONS } from '../sectionIcons';
import { useSettingsMenu } from '../hooks/useSettingsMenu';
import { ProfileSummaryCardMobile } from './ProfileSummaryCardMobile';
import { SettingsMenuMobile } from './SettingsMenuMobile';

/** Settings root: the section list on mobile, a redirect to the first section on desktop. */
export function SettingsIndexPage() {
  const { t } = useTranslation('settings');
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const menuItems = useSettingsMenu();

  // useIsDesktop starts as true before it measures, so the query is read directly to avoid
  // bouncing a phone to the profile section on first render.
  useEffect(() => {
    if (window.matchMedia(LG_QUERY).matches) router.replace(SETTINGS_PAGES.profile);
  }, [isDesktop, router]);

  if (isDesktop) return null;

  const items = menuItems.map((item) => ({
    ...item,
    label: item.key === 'profile' ? t('profile.editTitle') : item.label,
    icon: SETTINGS_SECTION_ICONS[item.key],
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('profile.title')} backHref="/admin/options" showLogout />
      <ProfileSummaryCardMobile />
      <SettingsMenuMobile
        title={t('title')}
        items={items}
        onSelect={(key) => router.push(SETTINGS_PAGES[key as SettingsPageKey])}
      />
    </div>
  );
}
