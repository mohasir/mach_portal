'use client';
import { Divider, Empty, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useCatalogVocabulary } from '@/features/tenant/hooks/useCatalogVocabulary';
import { ProductThumb, productForLine, type Product } from '@/features/catalog';
import type { EventType } from '@/features/event-types';
import { useLocationSettings } from '@/features/settings';
import { AddressLines } from '@/components/shared/AddressLines';
import { formatQuantity } from '@/lib/format/quantity';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import type { BuilderTotals } from '../../../builderTotals';
import { useQuoteBuilder } from '../../../hooks/useQuoteBuilder';
import { newClientName } from '../../../helpers';
import { usePeriodLabel } from '../../../hooks/usePeriodLabel';
import { lineUnit } from '../../../lineHelpers';
import { QuoteLineItem } from '../../QuoteLineItem';
import { QuoteSummary } from '../../QuoteSummary';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { useFeature } from '@/lib/auth/useFeature';

interface QuotePreviewProps {
  catalog: Product[];
  eventTypes: EventType[];
  totals: BuilderTotals;
  readOnly?: boolean;
  quoteCreatedAt?: Date | string;
}

export function QuotePreview({
  catalog,
  eventTypes,
  totals,
  readOnly,
  quoteCreatedAt,
}: QuotePreviewProps) {
  const { t } = useTranslation('quotes');
  const vocabulary = useCatalogVocabulary();
  const { date } = useDateFormatter();
  const periodLabel = usePeriodLabel();
  const { state, removeLine, setFields } = useQuoteBuilder();
  const { data: locationSettings } = useLocationSettings();
  const eventsActive = useFeature('events');

  const eventType = eventTypes.find((e) => e.id === state.eventTypeId);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Typography.Title level={4} className="font-heading text-navy m-0! shrink-0">
        {t('builder.preview.title')} {state.lines.length > 0 && `(${state.lines.length})`}
      </Typography.Title>
      <Divider className="mt-3 mb-3 shrink-0" />

      <div className="flex shrink-0 flex-col gap-1 text-base">
        <div className="flex justify-between">
          <span className="text-gray-500">{t('builder.preview.client')}</span>
          <span className="font-medium">
            {newClientName(state.newClient) || state.clientName || '—'}
          </span>
        </div>
        {eventsActive && (
          <>
            <div className="flex justify-between">
              <span className="text-gray-500">{t('builder.preview.eventType')}</span>
              <span>{eventType?.name ?? '—'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">{t('builder.preview.eventDate')}</span>
              <span>{state.eventDate ? date(state.eventDate) : '—'}</span>
            </div>
          </>
        )}
        {(state.address || state.region || state.locality) && (
          <div className="flex items-start justify-between">
            <span className="text-gray-500">{t('builder.preview.address')}</span>
            <AddressLines
              address={state.address}
              country={state.country ?? locationSettings?.country}
              region={state.region}
              locality={state.locality}
              className="text-right"
            />
          </div>
        )}
      </div>

      <Divider className="my-3 shrink-0" />

      {state.lines.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t('builder.lines.empty', vocabulary)}
        />
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {[...state.lines]
            .sort((a, b) => {
              const nameA = catalog.find((p) => p.id === a.productId)?.name ?? '';
              const nameB = catalog.find((p) => p.id === b.productId)?.name ?? '';
              return nameA.localeCompare(nameB);
            })
            .map((line) => {
              const product = catalog.find((p) => p.id === line.productId);
              if (!product) return null;
              const selectedIds = Object.values(line.selections).flat();
              const groups = productForLine(product, selectedIds, quoteCreatedAt)
                .optionGroups.map((group) => {
                  const isIncluded = group.selectionType === 'included';
                  const options = isIncluded
                    ? group.options
                    : group.options.filter((o) => (line.selections[group.id] ?? []).includes(o.id));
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
                  key={line.key}
                  media={<ProductThumb product={product} size="xs" />}
                  name={product.name}
                  quantity={formatQuantity(line.quantity, lineUnit(line, product))}
                  period={
                    line.periodType && line.periodStart
                      ? periodLabel(line.periodType, line.periodStart)
                      : undefined
                  }
                  total={line.subtotal}
                  groups={groups}
                  onRemove={readOnly ? undefined : () => removeLine(line.key)}
                />
              );
            })}
        </div>
      )}

      <Divider className="my-3 shrink-0" />

      <WrapperCard className="border-line border-2 bg-primary/5">
        <QuoteSummary
          className="shrink-0"
          subtotal={totals.totals.subtotal}
          discountAmount={totals.totals.discountAmount}
          taxRows={totals.taxRows}
          charges={totals.chargeRows}
          total={totals.totals.total}
          depositRate={totals.totals.depositRate}
          depositAmount={totals.totals.depositAmount}
          onChangeDepositRate={readOnly ? undefined : (rate) => setFields({ depositRate: rate })}
        />
      </WrapperCard>
    </div>
  );
}
