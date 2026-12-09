'use client';
import { Tag, type TableColumnsType } from 'antd';
import { BadgeCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTableRowActions } from '@/components/shared/DataTable';
import { AvatarUser } from '@/components/shared/AvatarUser';
import { RoleTag } from '@/components/shared/RoleTag';
import { InvitationStatusTag } from './InvitationStatusTag';
import { useUserRowActions } from '../hooks/useUserRowActions';
import type { User } from '../types';

interface UseUsersColumnsParams {
  onEdit: (user: User) => void;
  onDelete: (user: User) => void;
  onPasswordSetupLink: (
    url: string,
    name: string,
    email: string,
    reason: 'create' | 'reset',
  ) => void;
  /** Invitations list: shows the invitation status and drops the verified column. */
  invitations?: boolean;
}

export function useUsersColumns({
  onEdit,
  onDelete,
  onPasswordSetupLink,
  invitations = false,
}: UseUsersColumnsParams): TableColumnsType<User> {
  const { t } = useTranslation('users');
  const { t: tc } = useTranslation('common');
  const rowActions = useUserRowActions({ onEdit, onDelete, onPasswordSetupLink });

  const verifiedColumn: TableColumnsType<User>[number] = {
    title: t('columns.emailVerified'),
    dataIndex: 'emailVerified',
    key: 'emailVerified',
    responsive: ['lg'],
    render: (verified: boolean) =>
      verified ? (
        <Tag color="green" icon={<BadgeCheck size={14} />}>
          {tc('yes')}
        </Tag>
      ) : (
        <Tag>{tc('no')}</Tag>
      ),
  };

  return [
    {
      title: t('columns.name'),
      key: 'name',
      render: (_, user) => (
        <AvatarUser
          name={user.name}
          email={user.email}
          extra={
            invitations ? (
              <span className="mt-1 block">
                <InvitationStatusTag user={user} />
              </span>
            ) : undefined
          }
        />
      ),
    },
    ...(invitations ? [] : [verifiedColumn]),
    {
      title: t('columns.role'),
      dataIndex: 'role',
      key: 'role',
      render: (role: User['role']) => <RoleTag role={role} />,
    },
    {
      title: '',
      key: 'actions',
      width: 56,
      align: 'right',
      render: (_, user) => (
        <DataTableRowActions actions={rowActions(user)} label={tc('table.actions')} />
      ),
    },
  ];
}
