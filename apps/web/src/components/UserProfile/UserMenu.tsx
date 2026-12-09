'use client';
import { Dropdown, Flex, Typography } from 'antd';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { AvatarUser } from '@/components/shared/AvatarUser';
import { WrapperSpin } from '@/components/shared/WrapperSpin';
import { useOrganizationMenu } from '@/features/organization';
import { useChangePreferences } from '@/features/settings';
import {
  useActiveTenantStatus,
  useCanSwitchTenant,
  useIsPlatformAdmin,
  useSignOut,
} from '@/features/tenant';
import { useSession } from '@/lib/auth/client';
import { CONSOLE_ROUTE, SELECT_ORGANIZATION_ROUTE } from '@/lib/auth/navigation';
import { useLocaleStore } from '@/lib/stores/locale.store';
import { useTimeFormatStore } from '@/lib/stores/timeFormat.store';
import { buildUserMenuItems } from './menuItems';

export function UserMenu() {
  const { t } = useTranslation('admin');
  const { t: tt } = useTranslation('tenant');
  const { t: tk } = useTranslation('console');
  const { t: ts } = useTranslation('settings');
  const router = useRouter();
  const { data } = useSession();
  const user = data?.user;
  const canSwitchTenant = useCanSwitchTenant();
  const showOrganization = useOrganizationMenu().length > 0;
  const isPlatformAdmin = useIsPlatformAdmin();
  const pathname = usePathname() ?? '';
  const onLogout = useSignOut();
  const { hasTenant } = useActiveTenantStatus(!!user);
  const { change, switchingLocale } = useChangePreferences({ persist: hasTenant });
  const locale = useLocaleStore((s) => s.locale);
  const timeFormat = useTimeFormatStore((s) => s.timeFormat);

  const items = buildUserMenuItems({
    email: user?.email ?? '',
    locale,
    timeFormat,
    showSettings: hasTenant,
    showOrganization: hasTenant && showOrganization,
    showConsole: isPlatformAdmin && !pathname.startsWith(CONSOLE_ROUTE),
    showSwitchTenant: canSwitchTenant,
    labels: {
      settings: t('nav.settings'),
      organization: t('nav.organizationSettings'),
      language: ts('userPreferences.language'),
      timeFormat: ts('userPreferences.timeFormat'),
      console: tk('menu.backToConsole'),
      switchTenant: tt('menu.switch'),
      logout: t('common.logout'),
      locales: {
        es: ts('userPreferences.languages.es'),
        en: ts('userPreferences.languages.en'),
      },
      timeFormats: {
        '12h': ts('userPreferences.timeFormats.12h'),
        '24h': ts('userPreferences.timeFormats.24h'),
      },
    },
    onSettings: () => router.push('/admin/settings'),
    onOrganization: () => router.push('/admin/organization'),
    onConsole: () => router.push(CONSOLE_ROUTE),
    onSwitchTenant: () => router.push(SELECT_ORGANIZATION_ROUTE),
    onLocale: (value) => void change({ locale: value }),
    onTimeFormat: (value) => void change({ timeFormat: value }),
    onLogout,
  });

  return (
    <>
      <WrapperSpin spinning={switchingLocale} />
      <Dropdown menu={{ items }} trigger={['click']} placement="bottomRight">
        <Flex align="center" gap={8} className="cursor-pointer">
          <AvatarUser
            name={user?.name ?? user?.email ?? ''}
            image={user?.image}
            showDetails={false}
          />
          <Typography.Text className="text-navy hidden font-medium md:inline">
            {user?.name ?? user?.email}
          </Typography.Text>
        </Flex>
      </Dropdown>
    </>
  );
}
