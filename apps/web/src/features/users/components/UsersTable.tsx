'use client';
import type { ReactNode } from 'react';
import { Input } from 'antd';
import { Send, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paginationOf, type UsersListQuery } from '@repo/schemas';
import { DataTable, useDataTable } from '@/components/shared/DataTable';
import { useDeleteUser, useUsersList } from '../hooks/useUsers';
import { useUsersColumns } from './columns';
import { UserCard } from './UserCard';
import type { User } from '../types';

interface UsersTableProps {
  onEdit: (user: User) => void;
  onPasswordSetupLink: (
    url: string,
    name: string,
    email: string,
    reason: 'create' | 'reset',
  ) => void;
}

// A page of invitations is never paginated: they are few and must all be visible to be acted on.
const INVITATIONS_PAGE_SIZE = 100;

function SectionLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="text-muted flex items-center gap-2 text-sm">
      {icon}
      {children}
    </div>
  );
}

export function UsersTable({ onEdit, onPasswordSetupLink }: UsersTableProps) {
  const { t } = useTranslation('users');
  const { t: tc } = useTranslation('common');
  const table = useDataTable<UsersListQuery['sortBy']>({ defaultSortBy: 'createdAt' });
  const { search, sortBy, sortDir } = table.query;
  const { data, isLoading } = useUsersList({ ...table.query, status: 'active' });
  const { data: invitations } = useUsersList({ search, sortBy, sortDir, status: 'pending' });
  const { deleteUser } = useDeleteUser();

  const onDelete = (user: User) => deleteUser(user.id);
  const memberColumns = useUsersColumns({ onEdit, onDelete, onPasswordSetupLink });
  const invitationColumns = useUsersColumns({
    onEdit,
    onDelete,
    onPasswordSetupLink,
    invitations: true,
  });

  const renderCard = (user: User) => (
    <UserCard
      user={user}
      onEdit={onEdit}
      onDelete={onDelete}
      onPasswordSetupLink={onPasswordSetupLink}
    />
  );

  return (
    <div className="flex flex-col gap-6">
      <Input.Search
        allowClear
        placeholder={tc('table.search')}
        onSearch={table.tableProps.onSearch}
        className="w-full sm:max-w-xs"
      />

      {!!invitations?.items.length && (
        <div className="flex flex-col gap-3">
          <SectionLabel icon={<Send size={16} />}>{t('sections.invitations')}</SectionLabel>
          <DataTable<User>
            rowKey="id"
            columns={invitationColumns}
            mobileRenderType="card"
            renderCard={renderCard}
            dataSource={invitations.items}
            pageSize={INVITATIONS_PAGE_SIZE}
          />
        </div>
      )}

      <div className="flex flex-col gap-3">
        <SectionLabel icon={<Users size={16} />}>{t('sections.members')}</SectionLabel>
        <DataTable<User>
          {...table.tableProps}
          onSearch={undefined}
          rowKey="id"
          columns={memberColumns}
          mobileRenderType="card"
          renderCard={renderCard}
          dataSource={data?.items}
          loading={isLoading}
          total={paginationOf(data)?.total}
          emptyText={t('empty')}
        />
      </div>
    </div>
  );
}
