'use client';
import { Radio } from 'antd';
import { useTranslation } from 'react-i18next';
import { PAYMENT_METHOD_ICONS, type usePaymentMethodOptions } from '@/features/payment-methods';

interface PaymentMethodPickerProps {
  methods: NonNullable<ReturnType<typeof usePaymentMethodOptions>['data']>;
  value: string | undefined;
  onChange: (methodId: string) => void;
}

/** The payment method an invoice shows the client as its instructions. */
export function PaymentMethodPicker({ methods, value, onChange }: PaymentMethodPickerProps) {
  const { t } = useTranslation('invoices');

  return (
    <div className="flex flex-col gap-2">
      <div>
        <div className="font-medium">{t('createAndInvoice.method')}</div>
        <div className="text-xs text-gray-500">{t('createAndInvoice.methodCaption')}</div>
      </div>
      <Radio.Group
        value={value}
        onChange={(event) => onChange(event.target.value as string)}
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
  );
}
