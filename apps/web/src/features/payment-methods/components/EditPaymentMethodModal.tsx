'use client';
import { useTranslation } from 'react-i18next';
import type { UpdatePaymentMethodInput } from '@repo/schemas';
import { WrapperModal } from '@/components/shared/WrapperModal';
import { useUpdatePaymentMethod } from '../hooks/usePaymentMethods';
import type { PaymentMethodItem } from '../types';
import { PaymentMethodForm } from './PaymentMethodForm';

interface EditPaymentMethodModalProps {
  method: PaymentMethodItem | null;
  onClose: () => void;
}

export function EditPaymentMethodModal({ method, onClose }: EditPaymentMethodModalProps) {
  const { t } = useTranslation('paymentMethods');
  const { updatePaymentMethod, isPending } = useUpdatePaymentMethod();

  const onSubmit = async (values: UpdatePaymentMethodInput) => {
    if (!method) return;
    await updatePaymentMethod(method.id, values);
    onClose();
  };

  return (
    <WrapperModal open={!!method} onCancel={onClose} title={t('edit.title')}>
      {method && (
        <PaymentMethodForm
          key={method.id}
          method={method}
          onSubmit={onSubmit}
          isPending={isPending}
        />
      )}
    </WrapperModal>
  );
}
