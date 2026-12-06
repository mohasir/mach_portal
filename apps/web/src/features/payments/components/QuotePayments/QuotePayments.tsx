'use client';
import { useState } from 'react';
import { Skeleton } from 'antd';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { useCan } from '@/lib/auth/useCan';
import { canRegisterPayment } from '../../helpers';
import { useQuotePayments } from '../../hooks/usePayments';
import { PaymentHistoryCard } from './PaymentHistoryCard';
import { PaymentSummaryCard } from './PaymentSummaryCard';
import { RegisterPaymentDialog } from './RegisterPaymentDialog';

export function QuotePayments({ quoteId }: { quoteId: string }) {
  const can = useCan();
  const { data: summary, isLoading } = useQuotePayments(quoteId);
  const [registerOpen, setRegisterOpen] = useState(false);

  if (isLoading || !summary) return <Skeleton active paragraph={{ rows: 4 }} />;

  const balance = summary.total - summary.totalPaid;
  const canCreate = can({ [RESOURCES.PAYMENT]: [ACTIONS.CREATE] });
  const takesPayments = canRegisterPayment({
    stageId: summary.stageId,
    isArchived: summary.isArchived,
    balance,
  });

  return (
    <div className="flex flex-col gap-4">
      <PaymentSummaryCard
        summary={summary}
        onRegister={canCreate && takesPayments ? () => setRegisterOpen(true) : undefined}
      />
      <PaymentHistoryCard quoteId={quoteId} payments={summary.payments} />
      {canCreate && (
        <RegisterPaymentDialog
          quoteId={quoteId}
          total={summary.total}
          balance={balance}
          open={registerOpen}
          onClose={() => setRegisterOpen(false)}
        />
      )}
    </div>
  );
}
