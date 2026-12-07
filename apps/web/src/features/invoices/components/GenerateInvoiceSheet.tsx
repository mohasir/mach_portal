'use client';
import { useState } from 'react';
import { Button, Skeleton } from 'antd';
import { useTranslation } from 'react-i18next';
import { WrapperDialog } from '@/components/shared/WrapperDialog';
import { NoPaymentMethodsAlert } from '@/features/payments';
import { usePaymentMethodOptions } from '@/features/payment-methods';
import { canSubmitInvoiceSheet } from '../helpers';
import { PaymentMethodPicker } from './PaymentMethodPicker';

interface GenerateInvoiceSheetProps {
  open: boolean;
  isPending: boolean;
  onClose: () => void;
  /** Without a method only when the organization has none. */
  onSubmit: (paymentMethodId: string | undefined) => void;
}

/** Bottom sheet below `md`, modal above: the payment method for the invoice of a quote. */
export function GenerateInvoiceSheet({
  open,
  isPending,
  onClose,
  onSubmit,
}: GenerateInvoiceSheetProps) {
  const { t } = useTranslation('invoices');
  const { data: methods } = usePaymentMethodOptions({ enabled: open });
  const [methodId, setMethodId] = useState<string>();

  return (
    <WrapperDialog
      open={open}
      onClose={onClose}
      title={t('generate.action')}
      footerClassName="shadow-[0_-4px_8px_-2px_rgba(0,0,0,0.08)]"
      footer={
        <div className="py-2 pt-4">
          <Button
            type="primary"
            block
            loading={isPending}
            disabled={!canSubmitInvoiceSheet({ methodCount: methods?.length, methodId })}
            onClick={() => onSubmit(methodId)}
          >
            {t('generate.action')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4 p-4">
        {!methods && <Skeleton active paragraph={{ rows: 3 }} />}
        {methods?.length === 0 && (
          <>
            <NoPaymentMethodsAlert />
            <p className="m-0 text-xs text-gray-500">{t('generate.withoutMethod')}</p>
          </>
        )}
        {!!methods?.length && (
          <PaymentMethodPicker methods={methods} value={methodId} onChange={setMethodId} />
        )}
      </div>
    </WrapperDialog>
  );
}
