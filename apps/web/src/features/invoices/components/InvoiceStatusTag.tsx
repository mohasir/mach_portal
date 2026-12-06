'use client';
import { Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import type { InvoiceStatus } from '@repo/schemas';
import { invoiceStatusColor } from '../helpers';

export function InvoiceStatusTag({ status }: { status: InvoiceStatus }) {
  const { t } = useTranslation('invoices');
  return (
    <Tag color={invoiceStatusColor(status)} className="m-0">
      {t(`status.${status}`)}
    </Tag>
  );
}
