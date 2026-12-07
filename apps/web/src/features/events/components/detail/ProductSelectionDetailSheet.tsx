'use client';
import { useTranslation } from 'react-i18next';
import { productForLine, type Product } from '@/features/catalog';
import { WrapperDialog } from '@/components/shared/WrapperDialog';
import { OptionGroupSelectList } from '@/features/quotes';
import type { EventDetail } from '../../types';
import { ProductSheetHeader } from './ProductSheetHeader';

interface ProductSelectionDetailSheetProps {
  line: EventDetail['lines'][number];
  product: Product;
  quoteCreatedAt: Date | string;
  open: boolean;
  onClose: () => void;
}

export function ProductSelectionDetailSheet({
  line,
  product,
  quoteCreatedAt,
  open,
  onClose,
}: ProductSelectionDetailSheetProps) {
  const { t } = useTranslation('events');

  const selectedIds = line.selections.flatMap((s) => s.optionIds);
  const groups = productForLine(product, selectedIds, quoteCreatedAt).optionGroups.filter(
    (group) => {
      if (group.selectionType === 'included') return group.options.length > 0;
      const selection = line.selections.find((s) => s.optionGroupId === group.id);
      return !!selection?.optionIds.length;
    },
  );

  return (
    <WrapperDialog open={open} onClose={onClose} title={t('detail.selections.detailTitle')}>
      <div className="flex flex-col gap-4 px-4 pb-8">
        <ProductSheetHeader
          product={product}
          quantity={line.quantity}
          unit={line.unit}
          subtotal={line.subtotal}
        />
        {groups.map((group) => (
          <OptionGroupSelectList
            key={group.id}
            group={group}
            selectedIds={line.selections.find((s) => s.optionGroupId === group.id)?.optionIds ?? []}
            readOnly
          />
        ))}
      </div>
    </WrapperDialog>
  );
}
