'use client';
import { Radio } from 'antd';
import { useTranslation } from 'react-i18next';
import { PAYMENT_METHOD_TYPES, type PaymentMethodType } from '@repo/schemas';
import { PAYMENT_METHOD_ICONS } from '../helpers';

interface PaymentMethodTypePickerProps {
  value?: PaymentMethodType;
  onChange?: (value: PaymentMethodType) => void;
}

export function PaymentMethodTypePicker({ value, onChange }: PaymentMethodTypePickerProps) {
  const { t } = useTranslation('paymentMethods');

  return (
    <Radio.Group
      className="grid w-full grid-cols-3 gap-2 sm:flex sm:flex-wrap"
      value={value}
      onChange={(event) => onChange?.(event.target.value as PaymentMethodType)}
    >
      {PAYMENT_METHOD_TYPES.map((type) => {
        const Icon = PAYMENT_METHOD_ICONS[type];
        return (
          <Radio
            key={type}
            value={type}
            className={`has-focus-visible:ring-primary me-0 aspect-square items-stretch rounded-xl border p-2 sm:w-32 after:hidden has-focus-visible:ring-2 ${
              type === value ? 'border-primary bg-primary/10' : 'border-gray-200'
            }`}
            // The card itself shows the selection; the dot stays in the page for keyboard users.
            classNames={{ icon: 'sr-only', label: 'flex flex-1 flex-col items-center px-0' }}
          >
            <span className="flex flex-1 items-center">
              <Icon size={30} />
            </span>
            <span className="text-center text-sm leading-tight text-balance">
              {t(`types.${type}`)}
            </span>
          </Radio>
        );
      })}
    </Radio.Group>
  );
}
