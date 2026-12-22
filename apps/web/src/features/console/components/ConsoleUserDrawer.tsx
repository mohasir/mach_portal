'use client';
import { Button, Divider, Drawer } from 'antd';
import { LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AvatarUser } from '@/components/shared/AvatarUser';
import { UserDrawerPreferences } from '@/components/UserProfile';
import { useActiveTenantStatus, useSignOut } from '@/features/tenant';
import { useSession } from '@/lib/auth/client';

export function ConsoleUserDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation('admin');
  const { data } = useSession();
  const user = data?.user;
  const { hasTenant } = useActiveTenantStatus(!!user);
  const onLogout = useSignOut();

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
        <AvatarUser name={user?.name ?? ''} email={user?.email} size={56} />

        <Divider className="m-0" />
        <UserDrawerPreferences persist={hasTenant} />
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
