'use client';
import type { TableColumnsType } from 'antd';
import { useTranslation } from 'react-i18next';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { useMoneyFormatter } from '@/lib/hooks/useMoneyFormatter';
import type { Invoice } from '../types';
import { InvoiceStatusTag } from './InvoiceStatusTag';

export function useInvoicesColumns(): TableColumnsType<Invoice> {
  const { t } = useTranslation('invoices');
  const { date } = useDateFormatter();
  const { money } = useMoneyFormatter();

  return [
    {
      title: t('columns.number'),
      dataIndex: 'number',
      key: 'number',
      sorter: true,
      render: (value: Invoice['number']) => <span className="text-primary">{value}</span>,
    },
    { title: t('columns.client'), dataIndex: 'clientName', key: 'clientName' },
    {
      title: t('columns.quote'),
      dataIndex: 'quoteNumber',
      key: 'quoteNumber',
      responsive: ['lg'],
    },
    {
      title: t('columns.issuedAt'),
      dataIndex: 'issuedAt',
      key: 'issuedAt',
      sorter: true,
      responsive: ['md'],
      render: (value: Invoice['issuedAt']) => date(value),
    },
    {
      title: t('columns.total'),
      dataIndex: 'total',
      key: 'total',
      sorter: true,
      align: 'right',
      render: (value: Invoice['total']) => money(value),
    },
    {
      title: t('columns.status'),
      dataIndex: 'status',
      key: 'status',
      render: (value: Invoice['status']) => <InvoiceStatusTag status={value} />,
    },
  ];
}
