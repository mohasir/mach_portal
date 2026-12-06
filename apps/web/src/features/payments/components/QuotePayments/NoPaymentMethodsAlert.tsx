'use client';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { WrapperAlert } from '@/components/shared/WrapperAlert';
import { useCan } from '@/lib/auth/useCan';

export function NoPaymentMethodsAlert() {
  const { t } = useTranslation('payments');
  const router = useRouter();
  const can = useCan();
  const canCreate = can({ [RESOURCES.PAYMENT_METHOD]: [ACTIONS.CREATE] });

  return (
    <WrapperAlert
      type="warning"
      closeable={false}
      title={t('quote.register.noMethods')}
      description={canCreate ? undefined : t('quote.register.noMethodsAsk')}
      actionText={canCreate ? t('quote.register.noMethodsLink') : undefined}
      onAction={() => router.push('/admin/payment-methods')}
    />
  );
}
