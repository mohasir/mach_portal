'use client';
import { useTranslation } from 'react-i18next';
import { PAYMENT_METHOD_TYPES, type PaymentMethodType } from '@repo/schemas';
import {
  FilterChipDateRange,
  FilterChips,
  FilterChipSelect,
} from '@/components/shared/FilterChips';
import { useClientsList } from '@/features/clients';
import { useEventTypesList } from '@/features/event-types';
import { PAYMENT_METHOD_ICONS, usePaymentMethodOptions } from '@/features/payment-methods';
import { useFeature } from '@/lib/auth/useFeature';
import { fromMethodChipValue, methodTypeChipValue, toMethodChipValue } from '../helpers';
import type { PaymentsFilters } from '../types';

interface PaymentsFilterChipsProps {
  filters: PaymentsFilters;
  onChange: (patch: Partial<PaymentsFilters>) => void;
}

export function PaymentsFilterChips({ filters, onChange }: PaymentsFilterChipsProps) {
  const { t } = useTranslation('payments');
  const { data: clients } = useClientsList({ nameOnly: true, sortBy: 'name', sortDir: 'asc' });
  const eventsActive = useFeature('events');
  const { data: eventTypes } = useEventTypesList(
    { sortBy: 'name', sortDir: 'asc' },
    { enabled: eventsActive },
  );
  const { data: methods } = usePaymentMethodOptions({ includeInactive: true });

  const methodOptions = [
    ...(methods ?? []).map((method) => ({
      value: method.id,
      label: method.isActive ? method.name : t('filters.inactiveMethod', { name: method.name }),
      icon: <MethodIcon type={method.type} />,
    })),
    ...PAYMENT_METHOD_TYPES.map((type) => ({
      value: methodTypeChipValue(type),
      label: t(`filters.methodType.${type}`),
      icon: <MethodIcon type={type} />,
    })),
  ];

  return (
    <FilterChips>
      <FilterChipDateRange
        label={t('filters.date')}
        disableFuture
        value={filters.date ?? {}}
        onChange={(date) => onChange({ date })}
      />
      <FilterChipSelect
        label={t('filters.client')}
        searchable
        options={(clients?.items ?? []).map((client) => ({
          value: client.id,
          label: client.fullName,
        }))}
        value={filters.clientIds ?? []}
        onChange={(ids) => onChange({ clientIds: toFilter(ids) })}
      />
      {eventsActive && (
        <FilterChipSelect
          label={t('filters.eventType')}
          options={(eventTypes?.items ?? []).map((type) => ({ value: type.id, label: type.name }))}
          value={filters.eventTypeIds ?? []}
          onChange={(ids) => onChange({ eventTypeIds: toFilter(ids) })}
        />
      )}
      <FilterChipSelect
        label={t('filters.method')}
        searchable
        options={methodOptions}
        value={toMethodChipValue(filters)}
        onChange={(values) => onChange(fromMethodChipValue(values))}
      />
    </FilterChips>
  );
}

function MethodIcon({ type }: { type: PaymentMethodType }) {
  const Icon = PAYMENT_METHOD_ICONS[type];
  return <Icon size={16} className="shrink-0" />;
}

/** An empty selection means "no filter", not "match nothing". */
const toFilter = <T,>(values: T[]) => (values.length ? values : undefined);
