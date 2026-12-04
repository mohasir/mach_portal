'use client';
import { Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import type { PaymentMethodItem } from '../types';

export function PaymentMethodStatusTag({ method }: { method: PaymentMethodItem }) {
  const { t } = useTranslation('paymentMethods');
  return (
    <Tag color={method.isActive ? 'green' : 'default'}>
      {method.isActive ? t('status.active') : t('status.inactive')}
    </Tag>
  );
}
