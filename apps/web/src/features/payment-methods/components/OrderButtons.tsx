'use client';
import { Button } from 'antd';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { PaymentMethodItem } from '../types';

export interface PaymentMethodOrdering {
  ids: string[];
  isPending: boolean;
  onMove: (id: string, offset: -1 | 1) => void;
}

export function OrderButtons({
  method,
  ordering,
}: {
  method: PaymentMethodItem;
  ordering: PaymentMethodOrdering;
}) {
  const { t } = useTranslation('paymentMethods');
  const index = ordering.ids.indexOf(method.id);

  return (
    <div className="flex gap-1">
      <Button
        type="text"
        icon={<ChevronUp size={16} />}
        aria-label={t('actions.moveUp')}
        disabled={ordering.isPending || index === 0}
        onClick={() => ordering.onMove(method.id, -1)}
      />
      <Button
        type="text"
        icon={<ChevronDown size={16} />}
        aria-label={t('actions.moveDown')}
        disabled={ordering.isPending || index === ordering.ids.length - 1}
        onClick={() => ordering.onMove(method.id, 1)}
      />
    </div>
  );
}
