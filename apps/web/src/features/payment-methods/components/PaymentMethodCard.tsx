'use client';
import { Card, Flex, Typography } from 'antd';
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

interface PaymentMethodCardProps extends PaymentMethodRowHandlers {
  method: PaymentMethodItem;
  ordering?: PaymentMethodOrdering;
}

export function PaymentMethodCard({ method, ordering, ...handlers }: PaymentMethodCardProps) {
  const { t } = useTranslation('paymentMethods');
  const { t: tc } = useTranslation('common');
  const rowActions = usePaymentMethodRowActions(handlers);
  const Icon = PAYMENT_METHOD_ICONS[method.type];
  const detail = mainDetail(method);

  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Icon size={20} className="mt-0.5 shrink-0" />
          <div className="flex min-w-0 flex-col">
            <Typography.Text strong className="text-base wrap-break-word">
              {method.name}
            </Typography.Text>
            <Typography.Text type="secondary" className="text-sm">
              {t(`types.${method.type}`)}
            </Typography.Text>
            {detail && (
              <Typography.Text type="secondary" className="text-sm break-all">
                {detail}
              </Typography.Text>
            )}
          </div>
        </div>
        <DataTableRowActions actions={rowActions(method)} label={tc('table.actions')} />
      </div>

      <Flex wrap gap={8} align="center" justify="space-between" className="mt-3">
        <PaymentMethodStatusTag method={method} />
        {ordering && <OrderButtons method={method} ordering={ordering} />}
      </Flex>
    </Card>
  );
}
