'use client';
import { useEffect, useState } from 'react';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { isCatalogItemOffered, type EventLineSelectionInput } from '@repo/schemas';
import { productForLine, type Product } from '@/features/catalog';
import { WrapperDialog } from '@/components/shared/WrapperDialog';
import { OptionGroupSelectList } from '@/features/quotes';
import { useUpdateEventSelections } from '../../hooks/useEventSelections';
import type { EventDetail } from '../../types';
import { ProductSheetHeader } from './ProductSheetHeader';

interface ProductSelectionsSheetProps {
  eventId: string;
  line: EventDetail['lines'][number];
  product: Product;
  open: boolean;
  onClose: () => void;
}

type GroupSelections = Record<string, string[]>;

function buildInitialState(line: EventDetail['lines'][number]): GroupSelections {
  return Object.fromEntries(line.selections.map((s) => [s.optionGroupId, s.optionIds]));
}

export function ProductSelectionsSheet({
  eventId,
  line,
  product,
  open,
  onClose,
}: ProductSelectionsSheetProps) {
  const { t } = useTranslation('events');
  const [selections, setSelections] = useState<GroupSelections>(() => buildInitialState(line));
  const { updateSelections, isPending } = useUpdateEventSelections();

  useEffect(() => {
    if (open) setSelections(buildInitialState(line));
  }, [open, line]);

  // A group no longer offered is left out of the payload, which keeps what was chosen in it.
  const selectGroups = productForLine(
    product,
    line.selections.flatMap((s) => s.optionIds),
  ).optionGroups.filter((g) => g.selectionType === 'select' && isCatalogItemOffered(g));

  const handleSave = async () => {
    const payload: EventLineSelectionInput[] = selectGroups.map((group) => ({
      quoteLineId: line.id,
      optionGroupId: group.id,
      optionIds: selections[group.id] ?? [],
    }));
    try {
      await updateSelections({ eventId, selections: payload });
      onClose();
    } catch {
      // error notified by useApiError
    }
  };

  return (
    <WrapperDialog
      open={open}
      onClose={onClose}
      title={t('detail.selections.sheetTitle')}
      footerClassName="shadow-[0_-4px_8px_-2px_rgba(0,0,0,0.08)]"
      footer={
        <div className="py-2 pt-4">
          <Button type="primary" block loading={isPending} onClick={() => void handleSave()}>
            {t('detail.selections.save')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6 px-4 pb-4">
        <ProductSheetHeader
          product={product}
          quantity={line.quantity}
          unit={line.unit}
          subtotal={line.subtotal}
        />
        <div className="flex flex-col gap-2">
          {selectGroups.map((group) => (
            <OptionGroupSelectList
              key={group.id}
              group={group}
              selectedIds={selections[group.id] ?? []}
              onChange={(optionIds) =>
                setSelections((prev) => ({ ...prev, [group.id]: optionIds }))
              }
            />
          ))}
        </div>
      </div>
    </WrapperDialog>
  );
}
