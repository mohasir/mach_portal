'use client';
import { ConfigProvider, Menu, type MenuProps } from 'antd';
import { ArrowLeft } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import {
  SETTINGS_PAGES,
  SETTINGS_SECTION_ICONS,
  settingsKeyFromPathname,
  useSettingsMenu,
} from '@/features/settings';
import { DEFAULT_REDIRECT_HOME } from '@/lib/auth/navigation';
import { SIDEBAR_MENU_PROPS, SIDEBAR_THEME } from './sidebarMenu';

interface SettingsSidebarNavProps {
  collapsed?: boolean;
  onNavigate?: () => void;
}

/** Sidebar content while inside Settings: a way back plus the settings sections. */
export function SettingsSidebarNav({ collapsed = false, onNavigate }: SettingsSidebarNavProps) {
  const { t } = useTranslation('common');
  const router = useRouter();
  const pathname = usePathname() ?? '';
  const sections = useSettingsMenu();
  const activeKey = settingsKeyFromPathname(pathname);

  const items: NonNullable<MenuProps['items']> = [];
  sections.forEach((section) => {
    const Icon = SETTINGS_SECTION_ICONS[section.key];
    const item = { key: section.key, icon: <Icon size={16} />, label: section.label };
    const last = items[items.length - 1];
    if (last && 'type' in last && last.type === 'group' && last.key === `group-${section.group}`) {
      (last.children as NonNullable<MenuProps['items']>).push(item);
    } else {
      items.push({
        key: `group-${section.group}`,
        type: 'group',
        label: collapsed ? '' : section.group,
        children: [item],
      });
    }
  });

  const goTo = (to: string) => {
    router.push(to);
    onNavigate?.();
  };

  return (
    <ConfigProvider theme={SIDEBAR_THEME}>
      <Menu
        {...SIDEBAR_MENU_PROPS}
        selectable={false}
        items={[{ key: 'back', icon: <ArrowLeft size={16} />, label: t('back') }]}
        onClick={() => goTo(DEFAULT_REDIRECT_HOME)}
      />
      <Menu
        {...SIDEBAR_MENU_PROPS}
        selectedKeys={activeKey ? [activeKey] : []}
        items={items}
        onClick={({ key }) => goTo(SETTINGS_PAGES[key as keyof typeof SETTINGS_PAGES])}
      />
    </ConfigProvider>
  );
}
