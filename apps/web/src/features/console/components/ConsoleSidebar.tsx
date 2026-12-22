'use client';
import { Button, ConfigProvider, Layout, Menu } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TbLayoutSidebar } from 'react-icons/tb';
import { useTranslation } from 'react-i18next';
import { Logo } from '@/components/shared/Logo';
import { SIDEBAR_MENU_PROPS, SIDEBAR_THEME } from '@/components/shared/Sidebar/sidebarMenu';
import { CONSOLE_ROUTE } from '@/lib/auth/navigation';
import { useLayoutStore } from '@/lib/stores/layout.store';
import { useConsoleNav } from '../hooks/useConsoleNav';

export function ConsoleSidebar() {
  const { t } = useTranslation('console');
  const { t: ta } = useTranslation('admin');
  const router = useRouter();
  const { items, activeHref } = useConsoleNav();
  const collapsed = useLayoutStore((s) => s.sidebarCollapsed);
  const toggleCollapsed = useLayoutStore((s) => s.toggleSidebarCollapsed);

  return (
    <Layout.Sider
      theme="light"
      width={248}
      collapsedWidth={80}
      collapsed={collapsed}
      trigger={null}
      className="border-line h-full border-r"
    >
      <div className="bg-surface flex h-full flex-col">
        <div
          className={`flex shrink-0 items-center ${
            collapsed
              ? 'flex-col justify-center gap-1 py-3'
              : 'h-16 justify-between gap-2 pr-3 pl-5'
          }`}
        >
          <Link
            href={CONSOLE_ROUTE}
            className={`flex min-w-0 items-center transition-opacity hover:opacity-80 ${
              collapsed ? '' : 'h-8 w-36'
            }`}
          >
            <Logo iconOnly={collapsed} />
          </Link>
          <Button
            type="text"
            onClick={toggleCollapsed}
            icon={<TbLayoutSidebar size={20} />}
            aria-label={ta('topbar.toggleMenu')}
            className="shrink-0"
          />
        </div>

        <ConfigProvider theme={SIDEBAR_THEME}>
          <nav aria-label={t('nav.label')} className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
            <Menu
              {...SIDEBAR_MENU_PROPS}
              selectedKeys={[activeHref]}
              items={items.map(({ href, icon: Icon, label }) => ({
                key: href,
                icon: <Icon size={16} />,
                label,
              }))}
              onClick={({ key }) => router.push(key)}
            />
          </nav>
        </ConfigProvider>
      </div>
    </Layout.Sider>
  );
}
