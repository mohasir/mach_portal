'use client';
import { useTranslation } from 'react-i18next';
import type { CreatePaymentMethodInput } from '@repo/schemas';
import { WrapperModal } from '@/components/shared/WrapperModal';
import { useCreatePaymentMethod } from '../hooks/usePaymentMethods';
import { PaymentMethodForm } from './PaymentMethodForm';

interface CreatePaymentMethodModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreatePaymentMethodModal({ open, onClose }: CreatePaymentMethodModalProps) {
  const { t } = useTranslation('paymentMethods');
  const { createPaymentMethod, isPending } = useCreatePaymentMethod();

  const onSubmit = async (values: CreatePaymentMethodInput) => {
    await createPaymentMethod(values);
    onClose();
  };

  return (
    <WrapperModal open={open} onCancel={onClose} title={t('create.title')}>
      {open && <PaymentMethodForm onSubmit={onSubmit} isPending={isPending} />}
    </WrapperModal>
  );
}
