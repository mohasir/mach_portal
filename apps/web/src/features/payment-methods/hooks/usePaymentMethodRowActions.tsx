'use client';
import { App } from 'antd';
import { Ban, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import type { RowActionItem } from '@/components/shared/DataTable';
import type { PaymentMethodItem } from '../types';

export interface PaymentMethodRowHandlers {
  onEdit: (method: PaymentMethodItem) => void;
  onToggleActive: (method: PaymentMethodItem) => void;
}

export function usePaymentMethodRowActions({ onEdit, onToggleActive }: PaymentMethodRowHandlers) {
  const { t } = useTranslation('paymentMethods');
  const { t: tc } = useTranslation('common');
  const { message } = App.useApp();

  return (method: PaymentMethodItem): RowActionItem[] => [
    {
      key: 'copyId',
      onClick: () => {
        void navigator.clipboard.writeText(method.id);
        message.success(tc('table.copied'));
      },
    },
    { type: 'divider' },
    {
      key: 'edit',
      guard: { [RESOURCES.PAYMENT_METHOD]: [ACTIONS.UPDATE] },
      onClick: () => onEdit(method),
    },
    method.isActive
      ? {
          key: 'deactivate',
          label: t('actions.deactivate'),
          icon: <Ban size={16} />,
          danger: true,
          guard: { [RESOURCES.PAYMENT_METHOD]: [ACTIONS.DISABLE] },
          onClick: () => onToggleActive(method),
          confirm: {
            title: t('deactivateConfirm.title', { name: method.name }),
            content: t('deactivateConfirm.content'),
            caption: t('deactivateConfirm.caption'),
            okText: t('actions.deactivate'),
          },
        }
      : {
          key: 'activate',
          label: t('actions.activate'),
          icon: <RotateCcw size={16} />,
          guard: { [RESOURCES.PAYMENT_METHOD]: [ACTIONS.ENABLE] },
          onClick: () => onToggleActive(method),
        },
  ];
}
