'use client';
import { ConfigProvider, Menu, type MenuProps } from 'antd';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SIDEBAR_MENU_PROPS, SIDEBAR_THEME } from './sidebarMenu';

export interface SidebarSection {
  key: string;
  label: string;
  group?: string;
  icon: LucideIcon;
}

interface SectionSidebarNavProps {
  sections: SidebarSection[];
  activeKey?: string;
  collapsed?: boolean;
  onSelect: (key: string) => void;
  onBack: () => void;
}

/** Sidebar content for a settings-like area: a way back plus its sections, grouped. */
export function SectionSidebarNav({
  sections,
  activeKey,
  collapsed = false,
  onSelect,
  onBack,
}: SectionSidebarNavProps) {
  const { t } = useTranslation('common');

  const items: NonNullable<MenuProps['items']> = [];
  sections.forEach(({ key, label, group, icon: Icon }) => {
    const item = { key, icon: <Icon size={16} />, label };
    if (!group) {
      items.push(item);
      return;
    }
    const last = items[items.length - 1];
    if (last && 'type' in last && last.type === 'group' && last.key === `group-${group}`) {
      (last.children as NonNullable<MenuProps['items']>).push(item);
    } else {
      items.push({
        key: `group-${group}`,
        type: 'group',
        label: collapsed ? '' : group,
        children: [item],
      });
    }
  });

  return (
    <ConfigProvider theme={SIDEBAR_THEME}>
      <Menu
        {...SIDEBAR_MENU_PROPS}
        selectable={false}
        items={[{ key: 'back', icon: <ArrowLeft size={16} />, label: t('back') }]}
        onClick={onBack}
      />
      <Menu
        {...SIDEBAR_MENU_PROPS}
        selectedKeys={activeKey ? [activeKey] : []}
        items={items}
        onClick={({ key }) => onSelect(key)}
      />
    </ConfigProvider>
  );
}
