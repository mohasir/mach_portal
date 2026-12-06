'use client';
import { useState } from 'react';
import { Button, Radio, Skeleton, Switch } from 'antd';
import { useTranslation } from 'react-i18next';
import type { InvoiceSettlement } from '@repo/schemas';
import { WrapperDialog } from '@/components/shared/WrapperDialog';
import { NoPaymentMethodsAlert } from '@/features/payments';
import { PAYMENT_METHOD_ICONS, usePaymentMethodOptions } from '@/features/payment-methods';
import { showsCollectSwitch } from '../helpers';

export interface CreateInvoiceValues {
  paymentMethodId: string;
  collect: boolean;
}

interface CreateInvoiceSheetProps {
  open: boolean;
  /** Undefined while the organization's setting is still loading. */
  settlement: InvoiceSettlement | undefined;
  /** The user may register payments; without it the collect switch is not offered. */
  canCollect: boolean;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (values: CreateInvoiceValues) => void;
}

/** Bottom sheet below `md`, modal above: the payment method for the invoice and whether to collect. */
export function CreateInvoiceSheet({
  open,
  settlement,
  canCollect,
  isPending,
  onClose,
  onSubmit,
}: CreateInvoiceSheetProps) {
  const { t } = useTranslation('invoices');
  const { data: methods, isLoading } = usePaymentMethodOptions({ enabled: open });
  const [methodId, setMethodId] = useState<string>();
  const [collect, setCollect] = useState(false);
  const noMethods = methods?.length === 0;
  const ready = !!methodId && !!settlement;

  return (
    <WrapperDialog
      open={open}
      onClose={onClose}
      title={t('createAndInvoice.title')}
      footerClassName="shadow-[0_-4px_8px_-2px_rgba(0,0,0,0.08)]"
      footer={
        <div className="py-2 pt-4">
          <Button
            type="primary"
            block
            loading={isPending}
            disabled={!ready}
            onClick={() => onSubmit({ paymentMethodId: methodId!, collect })}
          >
            {t('createAndInvoice.submit')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4 p-4">
        {noMethods && <NoPaymentMethodsAlert />}
        {(isLoading || !methods) && <Skeleton active paragraph={{ rows: 3 }} />}
        {!!methods?.length && (
          <div className="flex flex-col gap-2">
            <div>
              <div className="font-medium">{t('createAndInvoice.method')}</div>
              <div className="text-xs text-gray-500">{t('createAndInvoice.methodCaption')}</div>
            </div>
            <Radio.Group
              value={methodId}
              onChange={(event) => setMethodId(event.target.value as string)}
              className="flex flex-col gap-2"
            >
              {methods.map((method) => {
                const MethodIcon = PAYMENT_METHOD_ICONS[method.type];
                return (
                  <Radio
                    key={method.id}
                    value={method.id}
                    className="m-0 w-full rounded-lg border border-gray-200 p-3"
                  >
                    <span className="flex items-center gap-2">
                      <MethodIcon size={16} className="shrink-0" />
                      {method.name}
                    </span>
                  </Radio>
                );
              })}
            </Radio.Group>
          </div>
        )}
        {settlement && showsCollectSwitch(settlement) && canCollect && (
          <label className="flex items-center justify-between gap-3">
            <span className="flex flex-col">
              <span className="font-medium">{t('createAndInvoice.collect')}</span>
              <span className="text-xs text-gray-500">{t('createAndInvoice.collectCaption')}</span>
            </span>
            <Switch checked={collect} onChange={setCollect} />
          </label>
        )}
        {settlement === 'always' && (
          <p className="m-0 text-xs text-gray-500">{t('createAndInvoice.always')}</p>
        )}
      </div>
    </WrapperDialog>
  );
}
