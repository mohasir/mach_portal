'use client';
import { useEffect, useState } from 'react';
import { Button, Flex, Typography } from 'antd';
import { useRouter } from 'next/navigation';
import { CircleHelp, Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Feature } from '@/lib/auth/Feature';
import { NotificationMenu } from '@/components/NotificationMenu/NotificationMenu';
import { UserMenu } from '@/components/UserProfile/UserMenu';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';

export function Topbar({ onToggleSidebar }: { onToggleSidebar: () => void }) {
  const { t } = useTranslation('admin');
  const { date } = useDateFormatter();
  const router = useRouter();
  const [today, setToday] = useState('');

  useEffect(() => {
    setToday(date(new Date()));
  }, [date]);

  return (
    <Flex align="center" justify="space-between" gap={16} className="w-full">
      <Flex align="center" gap={12}>
        <Button
          type="text"
          icon={<Menu size={18} />}
          onClick={onToggleSidebar}
          aria-label={t('topbar.toggleMenu')}
        />
        <Flex align="center" gap={8} className="text-muted sm:flex">
          <Typography.Text className="text-muted whitespace-nowrap">{today}</Typography.Text>
        </Flex>
      </Flex>

      <Flex align="center" gap={4}>
        <Button
          type="text"
          icon={<CircleHelp size={16} className="text-muted" />}
          onClick={() => router.push('/admin/settings/support')}
        >
          {t('nav.support')}
        </Button>
        <Feature name="notifications">
          <NotificationMenu />
        </Feature>
        {/* The buttons carry their own side padding; the avatar needs it to space evenly. */}
        <div className="pl-4">
          <UserMenu />
        </div>
      </Flex>
    </Flex>
  );
}
