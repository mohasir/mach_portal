'use client';
import { usePathname, useRouter } from 'next/navigation';
import {
  SETTINGS_PAGES,
  SETTINGS_SECTION_ICONS,
  settingsKeyFromPathname,
  useSettingsMenu,
} from '@/features/settings';
import { DEFAULT_REDIRECT_HOME } from '@/lib/auth/navigation';
import { SectionSidebarNav } from './SectionSidebarNav';

interface SettingsSidebarNavProps {
  collapsed?: boolean;
  onNavigate?: () => void;
}

export function SettingsSidebarNav({ collapsed = false, onNavigate }: SettingsSidebarNavProps) {
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const sections = useSettingsMenu().map((item) => ({
    ...item,
    icon: SETTINGS_SECTION_ICONS[item.key],
  }));

  const goTo = (to: string) => {
    router.push(to);
    onNavigate?.();
  };

  return (
    <SectionSidebarNav
      sections={sections}
      activeKey={settingsKeyFromPathname(pathname)}
      collapsed={collapsed}
      onSelect={(key) => goTo(SETTINGS_PAGES[key as keyof typeof SETTINGS_PAGES])}
      onBack={() => goTo(DEFAULT_REDIRECT_HOME)}
    />
  );
}
