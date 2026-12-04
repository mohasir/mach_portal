'use client';
import { Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { PageHeader } from '@/components/shared/PageHeader';
import { useCan } from '@/lib/auth/useCan';
import { PaymentMethodsTable } from './PaymentMethodsTable';

export function PaymentMethodsPage() {
  const { t } = useTranslation('paymentMethods');
  const can = useCan();
  const canCreate = can({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.CREATE] });
  const router = useRouter();
  const openCreate = canCreate ? () => router.push('/admin/payment-methods/new') : undefined;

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
      <PaymentMethodsTable onCreate={openCreate} />
    </div>
  );
}
