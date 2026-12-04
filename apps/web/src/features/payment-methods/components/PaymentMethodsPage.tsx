'use client';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { PageHeader } from '@/components/shared/PageHeader';
import { useCan } from '@/lib/auth/useCan';
import type { PaymentMethodItem } from '../types';
import { CreatePaymentMethodModal } from './CreatePaymentMethodModal';
import { EditPaymentMethodModal } from './EditPaymentMethodModal';
import { PaymentMethodsTable } from './PaymentMethodsTable';

export function PaymentMethodsPage() {
  const { t } = useTranslation('paymentMethods');
  const can = useCan();
  const canCreate = can({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.CREATE] });
  const [isCreateOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentMethodItem | null>(null);
  const openCreate = canCreate ? () => setCreateOpen(true) : undefined;

  return (
    <div>
      <PageHeader
        title={t('title')}
        backHref="/admin/options"
        actionLabel={canCreate ? t('index.add') : undefined}
        onAction={openCreate}
        mobileAction={
          openCreate ? { icon: Plus, onClick: openCreate, ariaLabel: t('index.add') } : undefined
        }
      />
      <PaymentMethodsTable onEdit={setEditing} onCreate={openCreate} />
      <CreatePaymentMethodModal open={isCreateOpen} onClose={() => setCreateOpen(false)} />
      <EditPaymentMethodModal method={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
