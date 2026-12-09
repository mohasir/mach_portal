'use client';
import { useTranslation } from 'react-i18next';
import { ProductThumb, productForLine, type Product } from '@/features/catalog';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { usePeriodLabel } from '../../hooks/usePeriodLabel';
import type { QuoteDetail } from '../../types';
import { QuoteLineItem } from '../QuoteLineItem';

interface QuoteIncludedServicesCardProps {
  detail: QuoteDetail;
  catalog: Product[];
}

export function QuoteIncludedServicesCard({ detail, catalog }: QuoteIncludedServicesCardProps) {
  const { t } = useTranslation('quotes');
  const periodLabel = usePeriodLabel();

  return (
    <WrapperCard title={t('detail.includedServices')} showDivider dividerClassName="mt-3 mb-3">
      <div className="flex flex-col">
        {detail.lines.map((line) => {
          const product = catalog.find((p) => p.id === line.productId);
          if (!product) return null;
          const selectedIds = line.selections.flatMap((s) => s.optionIds);
          const groups = productForLine(product, selectedIds, detail.createdAt)
            .optionGroups.map((group) => {
              const isIncluded = group.selectionType === 'included';
              const selection = line.selections.find((s) => s.optionGroupId === group.id);
              const options = isIncluded
                ? group.options
                : group.options.filter((o) => selection?.optionIds.includes(o.id));
              return {
                key: group.id,
                label: group.label,
                isIncluded,
                optionNames: options.map((option) => option.name),
              };
            })
            .filter((group) => group.optionNames.length > 0);

          return (
            <QuoteLineItem
              key={line.id}
              media={<ProductThumb product={product} size="xs" />}
              name={product.name}
              period={
                line.periodType && line.periodStart
                  ? periodLabel(line.periodType, line.periodStart)
                  : undefined
              }
              groups={groups}
            />
          );
        })}
      </div>
    </WrapperCard>
  );
}
