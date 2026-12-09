'use client';
import { Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import type { User } from '../types';

/** Where an invitation stands: waiting for the person, or its setup link ran out. */
export function InvitationStatusTag({ user }: { user: Pick<User, 'setupExpired'> }) {
  const { t } = useTranslation('users');
  return user.setupExpired ? (
    <Tag color="red">{t('pending.expired')}</Tag>
  ) : (
    <Tag color="orange">{t('pending.badge')}</Tag>
  );
}
