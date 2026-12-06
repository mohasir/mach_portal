'use client';
import { Divider } from 'antd';
import { useTranslation } from 'react-i18next';
import { IconBadge } from '@/components/shared/IconBadge';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { useMoneyFormatter } from '@/lib/hooks/useMoneyFormatter';
import { PAYMENT_METHOD_ICONS } from '@/features/payment-methods';
import type { Payment } from '../types';
import { WrapperCard } from '@/components/shared/WrapperCard';

interface PaymentRowCardProps {
  row: Payment;
  onClick: () => void;
}

export function PaymentRowCard({ row, onClick }: PaymentRowCardProps) {
  const { t } = useTranslation('payments');
  const { date } = useDateFormatter();
  const { money } = useMoneyFormatter();

  return (
    <WrapperCard onClick={onClick}>
      <div className="flex items-center gap-3">
        <IconBadge
          icon={PAYMENT_METHOD_ICONS[row.methodType]}
          shape="square"
          className="bg-gray-100"
        />
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{row.clientName}</div>
          <div className="truncate text-xs text-gray-500">
            {row.quoteNumber} · {date(row.paidAt)} · {row.methodName}
          </div>
        </div>
        <span className="font-semibold text-base">{money(row.amount)}</span>
      </div>
      {row.createdByName && (
        <>
          <Divider className="my-2" />
          <div className="truncate text-xs text-gray-500 italic">
            {t('card.registeredBy', { name: row.createdByName })}
          </div>
        </>
      )}
    </WrapperCard>
  );
}
