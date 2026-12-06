'use client';
import { useTranslation } from 'react-i18next';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { useMoneyFormatter } from '@/lib/hooks/useMoneyFormatter';
import type { Invoice } from '../types';
import { InvoiceStatusTag } from './InvoiceStatusTag';

interface InvoiceRowCardProps {
  row: Invoice;
  onClick: () => void;
}

export function InvoiceRowCard({ row, onClick }: InvoiceRowCardProps) {
  const { t } = useTranslation('invoices');
  const { date } = useDateFormatter();
  const { money } = useMoneyFormatter();

  return (
    <WrapperCard onClick={onClick}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{row.clientName}</div>
          <div className="truncate text-xs text-gray-500">
            {row.number} · {row.quoteNumber}
          </div>
          <div className="truncate text-xs text-gray-500">
            {t('card.issuedAt', { date: date(row.issuedAt) })}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="font-semibold text-base">{money(row.total)}</span>
          <InvoiceStatusTag status={row.status} />
        </div>
      </div>
    </WrapperCard>
  );
}
