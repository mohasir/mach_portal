'use client';
import { Button, Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { useMoneyFormatter } from '@/lib/hooks/useMoneyFormatter';
import { PAYMENT_STATUS_COLORS } from '../../helpers';
import type { QuotePayments } from '../../types';

interface PaymentSummaryCardProps {
  summary: QuotePayments;
  /** Absent when this role or this quote cannot take new payments. */
  onRegister?: () => void;
}

export function PaymentSummaryCard({ summary, onRegister }: PaymentSummaryCardProps) {
  const { t } = useTranslation('payments');
  const { money } = useMoneyFormatter();
  const balance = summary.total - summary.totalPaid;

  return (
    <WrapperCard
      title={t('quote.title')}
      extra={
        <Tag color={PAYMENT_STATUS_COLORS[summary.paymentStatus]}>
          {t(`quote.status.${summary.paymentStatus}`)}
        </Tag>
      }
    >
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-gray-500 text-xs">{t('quote.paid')}</span>
          <span className="text-2xl font-semibold text-green-600">{money(summary.totalPaid)}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-gray-500 text-xs">{t('quote.balance')}</span>
          <span className="text-2xl font-semibold text-red-600">{money(balance)}</span>
        </div>
      </div>

      <div className="border-line mt-4 flex items-center justify-between border-t pt-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-gray-500 text-xs">{t('quote.total')}</span>
          <span className="text-base font-semibold">{money(summary.total)}</span>
        </div>
        {onRegister && (
          <Button type="primary" onClick={onRegister}>
            {t('quote.register.title')}
          </Button>
        )}
      </div>
    </WrapperCard>
  );
}
