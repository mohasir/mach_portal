'use client';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { WrapperAlert } from '@/components/shared/WrapperAlert';
import { useCan } from '@/lib/auth/useCan';

export function NoPaymentMethodsAlert() {
  const { t } = useTranslation('events');
  const router = useRouter();
  const can = useCan();
  const canCreate = can({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.CREATE] });

  return (
    <WrapperAlert
      type="warning"
      closeable={false}
      title={t('detail.payments.register.noMethods')}
      description={canCreate ? undefined : t('detail.payments.register.noMethodsAsk')}
      actionText={canCreate ? t('detail.payments.register.noMethodsLink') : undefined}
      onAction={() => router.push('/admin/payment-methods')}
    />
  );
}
