'use client';
import { Empty, Skeleton } from 'antd';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import type { CreatePaymentMethodInput } from '@repo/schemas';
import { PageHeader } from '@/components/shared/PageHeader';
import { WrapperCard } from '@/components/shared/WrapperCard';
import {
  useCreatePaymentMethod,
  usePaymentMethodsList,
  useUpdatePaymentMethod,
} from '../hooks/usePaymentMethods';
import { PaymentMethodForm } from './PaymentMethodForm';

const LIST_HREF = '/admin/payment-methods';

interface PaymentMethodFormPageProps {
  methodId?: string;
}

export function PaymentMethodFormPage({ methodId }: PaymentMethodFormPageProps) {
  const { t } = useTranslation('paymentMethods');
  const router = useRouter();
  const { data, isLoading } = usePaymentMethodsList();
  const { createPaymentMethod, isPending: isCreating } = useCreatePaymentMethod();
  const { updatePaymentMethod, isPending: isUpdating } = useUpdatePaymentMethod();

  const isEdit = !!methodId;
  const method = data?.find((item) => item.id === methodId);

  const onSubmit = async (values: CreatePaymentMethodInput) => {
    if (method) await updatePaymentMethod(method.id, values);
    else await createPaymentMethod(values);
    router.replace(LIST_HREF);
  };

  return (
    <div>
      <PageHeader title={t(isEdit ? 'edit.title' : 'create.title')} backHref={LIST_HREF} />

      {isEdit && isLoading ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : isEdit && !method ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('empty')} className="mt-16" />
      ) : (
        <WrapperCard>
          <PaymentMethodForm
            key={methodId}
            method={method}
            onSubmit={onSubmit}
            isPending={isCreating || isUpdating}
          />
        </WrapperCard>
      )}
    </div>
  );
}
