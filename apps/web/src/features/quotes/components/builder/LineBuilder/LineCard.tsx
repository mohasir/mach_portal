'use client';
import { Button, Collapse, InputNumber, Select, Tag } from 'antd';
import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isCatalogItemOffered } from '@repo/schemas';
import type { Product } from '@/features/catalog';
import { MoneyInput } from '@/components/shared/Inputs/MoneyInput';
import { formatQuantity } from '@/lib/format/quantity';
import { useMoneyFormatter } from '@/lib/hooks/useMoneyFormatter';
import { useLineConfig } from '../../../hooks/useLineConfig';
import type { LineDraft } from '../../../hooks/useQuoteBuilder';
import {
  isQuantityLocked,
  lineMinQuantity,
  lineUnit,
  lineSubtotalForQuantity,
  selectableTiers,
  usesTierPicker,
} from '../../../lineHelpers';
import { LinePeriod } from '../LinePeriod';
import { OptionGroupChips } from './OptionGroupChips';

interface LineCardProps {
  line: LineDraft;
  product: Product;
  readOnly?: boolean;
  canEditPricing: boolean;
  onRemove: () => void;
  onChange: (payload: Partial<Pick<LineDraft, 'quantity' | 'subtotal' | 'periodStart'>>) => void;
  onSelectionChange: (optionGroupId: string, optionIds: string[]) => void;
}

export function LineCard({
  line,
  product,
  readOnly: formReadOnly,
  canEditPricing,
  onRemove,
  onChange,
  onSelectionChange,
}: LineCardProps) {
  const { t } = useTranslation('quotes');
  const { money } = useMoneyFormatter();
  const { priceTiersEnabled, configurableOptions } = useLineConfig();
  const minQuantity = lineMinQuantity(product, canEditPricing);
  const tierPicker = usesTierPicker(product, priceTiersEnabled);
  const quantityLocked = isQuantityLocked(product, priceTiersEnabled);
  // The API keeps such a line only as it is, so it can be removed but not edited.
  const unavailable = !isCatalogItemOffered(product);
  const readOnly = formReadOnly || unavailable;

  const handleTierChange = (quantity: number) => {
    const tier = product.priceTiers.find((pt) => pt.quantity === quantity);
    onChange({ quantity, subtotal: tier ? tier.price : line.subtotal });
  };

  const handleQuantityChange = (value: number | null) => {
    const quantity = value ?? minQuantity;
    onChange({
      quantity,
      subtotal: lineSubtotalForQuantity(product.price, quantity, line.subtotal),
    });
  };

  return (
    <Collapse
      size="small"
      defaultActiveKey={['line']}
      items={[
        {
          key: 'line',
          label: unavailable ? (
            <span className="flex flex-wrap items-center gap-2">
              {product.name}
              <Tag className="m-0">{t('builder.lines.unavailable')}</Tag>
            </span>
          ) : (
            product.name
          ),
          extra: !formReadOnly && (
            <Button
              type="text"
              size="small"
              danger
              icon={<Trash2 size={16} />}
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
              aria-label={t('builder.lines.remove')}
            />
          ),
          children: (
            <>
              <div className="mb-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{t('builder.lines.quantity')}</span>
                  {tierPicker ? (
                    <Select
                      disabled={readOnly}
                      value={line.quantity}
                      onChange={handleTierChange}
                      options={selectableTiers(product).map((tier) => ({
                        value: tier.quantity,
                        label: `${formatQuantity(tier.quantity, product.unit)} — ${money(tier.price)}`,
                      }))}
                    />
                  ) : (
                    <>
                      <InputNumber
                        disabled={readOnly || quantityLocked}
                        className="w-full"
                        min={minQuantity}
                        precision={0}
                        value={line.quantity}
                        onChange={handleQuantityChange}
                        suffix={lineUnit(line, product).code}
                      />
                      {quantityLocked && !readOnly && (
                        <span className="text-muted text-xs">{t('builder.lines.notQuotable')}</span>
                      )}
                    </>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{t('builder.lines.price')}</span>
                  <MoneyInput
                    disabled={readOnly || !canEditPricing}
                    className="w-full"
                    min={0}
                    value={line.subtotal}
                    onChange={(cents) => onChange({ subtotal: cents ?? 0 })}
                  />
                </div>
              </div>

              {line.periodType && line.periodStart && (
                <div className="mb-3 flex flex-col gap-1">
                  <span className="text-xs text-gray-500">{t('builder.lines.period')}</span>
                  <LinePeriod
                    periodType={line.periodType}
                    periodStart={line.periodStart}
                    readOnly={readOnly}
                    onChange={(periodStart) => onChange({ periodStart })}
                  />
                </div>
              )}

              <div className="flex flex-col gap-3">
                {product.optionGroups.map((group) => (
                  <OptionGroupChips
                    key={group.id}
                    group={group}
                    selectedIds={line.selections[group.id] ?? []}
                    onChange={(optionIds) => onSelectionChange(group.id, optionIds)}
                    readOnly={readOnly || !configurableOptions}
                  />
                ))}
              </div>
            </>
          ),
        },
      ]}
    />
  );
}
