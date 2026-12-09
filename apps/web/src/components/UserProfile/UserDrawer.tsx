'use client';
import { Button, Divider, Drawer } from 'antd';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, Building2, LayoutDashboard, LogOut, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AvatarUser } from '@/components/shared/AvatarUser';
import { RoleTag } from '@/components/shared/RoleTag';
import { useOrganizationMenu } from '@/features/organization';
import { useCanSwitchTenant, useIsPlatformAdmin, useSignOut } from '@/features/tenant';
import { useSession } from '@/lib/auth/client';
import { CONSOLE_ROUTE, SELECT_ORGANIZATION_ROUTE } from '@/lib/auth/navigation';
import { useCurrentRole } from '@/lib/auth/useCan';
import { UserDrawerPreferences } from './UserDrawerPreferences';

export function UserDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation('admin');
  const { t: tt } = useTranslation('tenant');
  const { t: tk } = useTranslation('console');
  const isPlatformAdmin = useIsPlatformAdmin();
  const canSwitchTenant = useCanSwitchTenant();
  const showOrganization = useOrganizationMenu().length > 0;
  const router = useRouter();
  const { data } = useSession();
  const user = data?.user;
  const role = useCurrentRole();

  const onLogout = useSignOut();

  const onSettings = () => {
    onClose();
    router.push('/admin/settings');
  };

  const onOrganization = () => {
    onClose();
    router.push('/admin/organization');
  };

  const onBackToConsole = () => {
    onClose();
    router.push(CONSOLE_ROUTE);
  };

  const onSwitchTenant = () => {
    onClose();
    router.push(SELECT_ORGANIZATION_ROUTE);
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      placement="right"
      size={300}
      title={null}
      closable={false}
    >
      <div className="flex h-full flex-col gap-6">
        <AvatarUser
          name={user?.name ?? ''}
          email={user?.email}
          size={56}
          extra={<RoleTag role={role} className="mt-1" />}
        />

        <div className="flex flex-col gap-1">
          <Button
            type="text"
            block
            icon={<Settings size={16} />}
            onClick={onSettings}
            className="justify-start"
          >
            {t('nav.settings')}
          </Button>
          {showOrganization && (
            <Button
              type="text"
              block
              icon={<Building2 size={16} />}
              onClick={onOrganization}
              className="justify-start"
            >
              {t('nav.organizationSettings')}
            </Button>
          )}
          {isPlatformAdmin && (
            <Button
              type="text"
              block
              icon={<LayoutDashboard size={16} />}
              onClick={onBackToConsole}
              className="justify-start"
            >
              {tk('menu.backToConsole')}
            </Button>
          )}
          {canSwitchTenant && (
            <Button
              type="text"
              block
              icon={<ArrowLeftRight size={16} />}
              onClick={onSwitchTenant}
              className="justify-start"
            >
              {tt('menu.switch')}
            </Button>
          )}
        </div>

        <Divider className="m-0" />
        <UserDrawerPreferences />
        <Divider className="m-0" />

        <Button
          type="text"
          danger
          block
          icon={<LogOut size={16} />}
          onClick={onLogout}
          className="justify-start"
        >
          {t('common.logout')}
        </Button>
      </div>
    </Drawer>
  );
}
