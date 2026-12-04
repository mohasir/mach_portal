'use client';
import { type TableColumnsType } from 'antd';
import { useTranslation } from 'react-i18next';
import { DataTableRowActions } from '@/components/shared/DataTable';
import { mainDetail, PAYMENT_METHOD_ICONS } from '../helpers';
import {
  usePaymentMethodRowActions,
  type PaymentMethodRowHandlers,
} from '../hooks/usePaymentMethodRowActions';
import type { PaymentMethodItem } from '../types';
import { OrderButtons, type PaymentMethodOrdering } from './OrderButtons';
import { PaymentMethodStatusTag } from './PaymentMethodTags';

interface UsePaymentMethodsColumnsParams extends PaymentMethodRowHandlers {
  ordering?: PaymentMethodOrdering;
}

export function usePaymentMethodsColumns({
  ordering,
  ...handlers
}: UsePaymentMethodsColumnsParams): TableColumnsType<PaymentMethodItem> {
  const { t } = useTranslation('paymentMethods');
  const { t: tc } = useTranslation('common');
  const rowActions = usePaymentMethodRowActions(handlers);

  const columns: TableColumnsType<PaymentMethodItem> = [
    { title: t('columns.name'), dataIndex: 'name', key: 'name' },
    {
      title: t('columns.type'),
      key: 'type',
      render: (_, method) => {
        const Icon = PAYMENT_METHOD_ICONS[method.type];
        return (
          <span className="flex items-center gap-2">
            <Icon size={16} className="shrink-0" />
            {t(`types.${method.type}`)}
          </span>
        );
      },
    },
    {
      title: t('columns.detail'),
      key: 'detail',
      responsive: ['md'],
      render: (_, method) => mainDetail(method) || '—',
    },
    {
      title: t('columns.status'),
      key: 'status',
      responsive: ['sm'],
      render: (_, method) => <PaymentMethodStatusTag method={method} />,
    },
    {
      title: '',
      key: 'actions',
      width: 56,
      align: 'right',
      render: (_, method) => (
        <DataTableRowActions actions={rowActions(method)} label={tc('table.actions')} />
      ),
    },
  ];

  if (!ordering) return columns;
  return [
    {
      title: t('columns.order'),
      key: 'order',
      width: 96,
      render: (_, method) => <OrderButtons method={method} ordering={ordering} />,
    },
    ...columns,
  ];
}
