'use client';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { PageHeader } from '@/components/shared/PageHeader';
import { useCan } from '@/lib/auth/useCan';
import { ClientsTable } from './ClientsTable';

export function ClientsPage() {
  const { t } = useTranslation('clients');
  const can = useCan();
  const canCreate = can({ [RESOURCES.CLIENT]: [ACTIONS.CREATE] });
  const router = useRouter();
  const openCreate = () => router.push('/admin/clients/new');

  return (
    <div>
      <PageHeader
        title={t('title')}
        backHref="/admin/options"
        actionLabel={canCreate ? t('index.add') : undefined}
        onAction={canCreate ? openCreate : undefined}
        mobileAction={
          canCreate ? { icon: Plus, onClick: openCreate, ariaLabel: t('index.add') } : undefined
        }
      />
      <ClientsTable />
    </div>
  );
}
