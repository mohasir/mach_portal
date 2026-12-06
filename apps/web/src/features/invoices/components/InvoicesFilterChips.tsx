'use client';
import { useTranslation } from 'react-i18next';
import { INVOICE_STATUSES } from '@repo/schemas';
import {
  FilterChipDateRange,
  FilterChips,
  FilterChipSelect,
} from '@/components/shared/FilterChips';
import { useClientsList } from '@/features/clients';
import type { InvoicesFilters } from '../types';

interface InvoicesFilterChipsProps {
  filters: InvoicesFilters;
  onChange: (patch: Partial<InvoicesFilters>) => void;
}

export function InvoicesFilterChips({ filters, onChange }: InvoicesFilterChipsProps) {
  const { t } = useTranslation('invoices');
  const { data: clients } = useClientsList({ nameOnly: true, sortBy: 'name', sortDir: 'asc' });

  return (
    <FilterChips>
      <FilterChipDateRange
        label={t('filters.date')}
        disableFuture
        value={filters.date ?? {}}
        onChange={(date) => onChange({ date })}
      />
      <FilterChipSelect
        label={t('filters.status')}
        options={INVOICE_STATUSES.map((status) => ({
          value: status,
          label: t(`status.${status}`),
        }))}
        value={filters.status ? [filters.status] : []}
        // The list filters by one status: ticking another replaces the previous one.
        onChange={(values) =>
          onChange({
            status: values.filter((value) => value !== filters.status).at(-1) as
              InvoicesFilters['status'] | undefined,
          })
        }
      />
      <FilterChipSelect
        label={t('filters.client')}
        searchable
        options={(clients?.items ?? []).map((client) => ({
          value: client.id,
          label: client.fullName,
        }))}
        value={filters.clientIds ?? []}
        onChange={(ids) => onChange({ clientIds: ids.length ? ids : undefined })}
      />
    </FilterChips>
  );
}
