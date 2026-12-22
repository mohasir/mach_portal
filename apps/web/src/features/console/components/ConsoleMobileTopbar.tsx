'use client';
import { useState } from 'react';
import { Flex, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { AvatarUser } from '@/components/shared/AvatarUser';
import { useSession } from '@/lib/auth/client';
import { ConsoleUserDrawer } from './ConsoleUserDrawer';

export function ConsoleMobileTopbar() {
  const { t } = useTranslation('console');
  const { t: ta } = useTranslation('admin');
  const { data } = useSession();
  const user = data?.user;
  const name = user?.name ?? user?.email ?? '';
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <>
      <Flex
        align="center"
        gap={10}
        className="min-w-0 cursor-pointer"
        onClick={() => setDrawerOpen(true)}
      >
        <AvatarUser name={name} image={user?.image} showDetails={false} />
        <div className="min-w-0">
          <Typography.Text className="text-navy block truncate text-base font-medium">
            {ta('topbar.greeting', { name })}
          </Typography.Text>
          <Typography.Text type="secondary" className="block truncate text-sm">
            {t('home.title')}
          </Typography.Text>
        </div>
      </Flex>

      <ConsoleUserDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
}
