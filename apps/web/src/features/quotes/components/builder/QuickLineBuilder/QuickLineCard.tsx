'use client';
import { useState } from 'react';
import { Button, InputNumber, Select, Tag } from 'antd';
import { Eye, ListChecks, Minus, Plus, SquarePen, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isCatalogItemOffered, type BillingPeriod } from '@repo/schemas';
import { ProductThumb, groupsToSelect, type Product } from '@/features/catalog';
import { WrapperDialog } from '@/components/shared/WrapperDialog';
import { IconBadge } from '@/components/shared/IconBadge';
import { IconButton } from '@/components/shared/IconButton';
import { MoneyInput } from '@/components/shared/Inputs/MoneyInput';
import { formatQuantity, type QuantityUnit } from '@/lib/format/quantity';
import { useMoneyFormatter } from '@/lib/hooks/useMoneyFormatter';
import { useLineConfig } from '../../../hooks/useLineConfig';
import { LinePeriod } from '../LinePeriod';
import {
  isQuantityLocked,
  lineMinQuantity,
  lineUnit,
  lineSubtotalForQuantity,
  selectableTiers,
  usesTierPicker,
} from '../../../lineHelpers';

interface QuickLineCardBaseProps {
  line: {
    quantity: number;
    subtotal: number;
    unit?: QuantityUnit | null;
    periodType?: BillingPeriod | null;
    periodStart?: string | null;
  };
  product: Product;
}

type QuickLineCardProps = QuickLineCardBaseProps &
  (
    | {
        mode: 'edit';
        canEditPricing: boolean;
        onRemove: () => void;
        onChange: (payload: { quantity?: number; subtotal?: number; periodStart?: string }) => void;
      }
    | {
        mode: 'selection';
        onEditSelection?: () => void;
        onShow: () => void;
        line: { selections: { optionGroupId: string; optionIds: string[] }[] };
      }
    | { mode: 'readOnly'; line: { unit: QuantityUnit } }
  );

export function QuickLineCard(props: QuickLineCardProps) {
  const { line, product, mode } = props;
  const { t } = useTranslation('quotes');
  const { money } = useMoneyFormatter();
  const [editOpen, setEditOpen] = useState(false);
  const { priceTiersEnabled } = useLineConfig();
  const unit = lineUnit(line, product);
  const minQuantity = lineMinQuantity(product, mode === 'edit' && props.canEditPricing);
  const tierPicker = usesTierPicker(product, priceTiersEnabled);
  const quantityLocked = isQuantityLocked(product, priceTiersEnabled);
  // The API keeps such a line only as it is, so it can be removed but not edited.
  const unavailable = mode === 'edit' && !isCatalogItemOffered(product);

  const selectGroups = groupsToSelect(product);
  const completedGroups =
    mode === 'selection'
      ? selectGroups.filter(
          (group) =>
            (props.line.selections.find((s) => s.optionGroupId === group.id)?.optionIds.length ??
              0) > 0,
        ).length
      : 0;

  const tiers = selectableTiers(product);
  const sortedTiers = [...tiers].sort((a, b) => a.quantity - b.quantity);
  const tierIndex = Math.max(
    0,
    sortedTiers.findIndex((tier) => tier.quantity === line.quantity),
  );

  const handleTierChange = (quantity: number) => {
    if (mode !== 'edit') return;
    const tier = product.priceTiers.find((pt) => pt.quantity === quantity);
    props.onChange({ quantity, subtotal: tier ? tier.price : line.subtotal });
  };

  const handleQuantityChange = (value: number | null) => {
    if (mode !== 'edit') return;
    const quantity = value ?? minQuantity;
    props.onChange({
      quantity,
      subtotal: lineSubtotalForQuantity(product.price, quantity, line.subtotal),
    });
  };

  const stepTier = (direction: 1 | -1) => {
    if (mode !== 'edit') return;
    if (!tierPicker) {
      handleQuantityChange(Math.max(minQuantity, line.quantity + direction));
      return;
    }
    const tier = sortedTiers[tierIndex + direction];
    if (tier) props.onChange({ quantity: tier.quantity, subtotal: tier.price });
  };

  return (
    <div className="border-line flex gap-3 rounded-xl border p-2">
      <ProductThumb product={product} size="md" />

      <div
        className={`flex min-w-0 flex-1 flex-col ${
          mode === 'edit' ? 'gap-3' : mode === 'selection' ? 'gap-1' : 'gap-2'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <span className="truncate text-base font-medium">{product.name}</span>
          {unavailable && <Tag className="m-0 shrink-0">{t('builder.lines.unavailable')}</Tag>}
          {mode === 'edit' && (
            <Button
              type="text"
              size="small"
              danger
              icon={
                <IconBadge
                  icon={X}
                  shape="square"
                  badgeSize="xs"
                  size={12}
                  rounded="rounded-md"
                  className="bg-error/20 text-error"
                />
              }
              onClick={props.onRemove}
              aria-label={t('builder.lines.remove')}
            />
          )}
          {mode === 'selection' && selectGroups.length > 0 && (
            <Tag
              className="m-0 shrink-0"
              color={
                completedGroups === 0
                  ? 'orange'
                  : completedGroups === selectGroups.length
                    ? 'green'
                    : 'default'
              }
            >
              {completedGroups === 0
                ? t('builder.lines.selectionsPending')
                : t('builder.lines.selectionsCount', {
                    done: completedGroups,
                    total: selectGroups.length,
                  })}
            </Tag>
          )}
        </div>

        {line.periodType && line.periodStart && (
          <LinePeriod
            periodType={line.periodType}
            periodStart={line.periodStart}
            readOnly={mode !== 'edit' || unavailable}
            onChange={(periodStart) => mode === 'edit' && props.onChange({ periodStart })}
          />
        )}

        <div className="flex flex-col gap-2 min-[375px]:flex-row min-[375px]:items-center min-[375px]:justify-between">
          {mode === 'edit' && !unavailable && tierPicker ? (
            <Select
              className="w-36 py-1"
              size="small"
              value={line.quantity}
              onChange={handleTierChange}
              options={tiers.map((tier) => ({
                value: tier.quantity,
                label: formatQuantity(tier.quantity, product.unit),
              }))}
            />
          ) : mode === 'edit' && !unavailable ? (
            <InputNumber
              className="w-36"
              size="small"
              disabled={quantityLocked}
              min={minQuantity}
              precision={0}
              value={line.quantity}
              onChange={handleQuantityChange}
              suffix={unit.code}
              aria-label={t('builder.lines.quantity')}
            />
          ) : (
            <span className="text-base text-gray-500">{formatQuantity(line.quantity, unit)}</span>
          )}
          <div className="flex items-center gap-2">
            {mode === 'edit' && !unavailable && props.canEditPricing && (
              <Button
                type="text"
                size="small"
                icon={
                  <IconBadge
                    icon={SquarePen}
                    shape="square"
                    badgeSize="xs"
                    size={12}
                    rounded="rounded-md"
                    className="bg-primary text-on-primary"
                  />
                }
                onClick={() => setEditOpen(true)}
                aria-label={t('builder.lines.edit')}
              />
            )}
            {mode === 'selection' && (
              <>
                <IconButton
                  icon={Eye}
                  size="xs"
                  onClick={props.onShow}
                  aria-label={t('builder.lines.show')}
                  className="bg-primary text-on-primary"
                />
                {props.onEditSelection && (
                  <IconButton
                    icon={ListChecks}
                    size="xs"
                    onClick={props.onEditSelection}
                    aria-label={t('builder.lines.editSelections')}
                    className="bg-primary text-on-primary"
                  />
                )}
              </>
            )}
            {mode !== 'selection' && (
              <span className="font-semibold text-base">{money(line.subtotal)}</span>
            )}
          </div>
        </div>
      </div>

      {mode === 'edit' && (
        <WrapperDialog
          open={editOpen}
          onClose={() => setEditOpen(false)}
          title={t('builder.lines.editTitle')}
        >
          <div className="flex flex-col gap-4 p-4 pb-8">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-gray-500">{t('builder.lines.quantity')}</span>
              <div className="quantity-stepper border-line focus-within:border-primary flex h-10 items-center justify-between rounded-lg border px-1">
                <Button
                  type="text"
                  icon={<Minus size={16} />}
                  disabled={
                    quantityLocked || (tierPicker ? tierIndex <= 0 : line.quantity <= minQuantity)
                  }
                  onClick={() => stepTier(-1)}
                  aria-label={t('builder.lines.decrease')}
                />
                <InputNumber
                  variant="borderless"
                  controls={false}
                  disabled={quantityLocked}
                  min={minQuantity}
                  precision={0}
                  className="flex-1 text-center font-semibold"
                  value={line.quantity}
                  onChange={(value) =>
                    tierPicker
                      ? props.onChange({ quantity: value ?? 1 })
                      : handleQuantityChange(value)
                  }
                />
                <Button
                  type="text"
                  icon={<Plus size={16} />}
                  disabled={quantityLocked || (tierPicker && tierIndex >= sortedTiers.length - 1)}
                  onClick={() => stepTier(1)}
                  aria-label={t('builder.lines.increase')}
                />
              </div>
              {quantityLocked && (
                <span className="text-muted text-xs">{t('builder.lines.notQuotable')}</span>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-gray-500">{t('builder.lines.price')}</span>
              <MoneyInput
                className="h-10 w-full"
                min={0}
                value={line.subtotal}
                onChange={(cents) => props.onChange({ subtotal: cents ?? 0 })}
              />
            </div>

            <Button type="primary" block onClick={() => setEditOpen(false)}>
              {t('builder.lines.editDone')}
            </Button>
          </div>
        </WrapperDialog>
      )}
    </div>
  );
}
