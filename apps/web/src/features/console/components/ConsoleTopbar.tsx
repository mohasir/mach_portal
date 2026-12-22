'use client';
import { useEffect, useState } from 'react';
import { Flex, Typography } from 'antd';
import { UserMenu } from '@/components/UserProfile';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';

export function ConsoleTopbar() {
  const { date } = useDateFormatter();
  const [today, setToday] = useState('');

  useEffect(() => {
    setToday(date(new Date()));
  }, [date]);

  return (
    <Flex align="center" justify="space-between" gap={16} className="w-full">
      <Typography.Text className="text-muted whitespace-nowrap">{today}</Typography.Text>
      <UserMenu />
    </Flex>
  );
}
