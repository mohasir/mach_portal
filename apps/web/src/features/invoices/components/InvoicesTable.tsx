'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { paginationOf, type InvoicesListQuery } from '@repo/schemas';
import { DataTable, useDataTable } from '@/components/shared/DataTable';
import { resolveDateRange } from '@/components/shared/FilterChips';
import { FilterToolbar } from '@/components/shared/FilterToolbar';
import { useInvoicesList } from '../hooks/useInvoices';
import type { Invoice, InvoicesFilters } from '../types';
import { useInvoicesColumns } from './columns';
import { InvoiceRowCard } from './InvoiceRowCard';
import { InvoicesFilterChips } from './InvoicesFilterChips';

const EMPTY_FILTERS: InvoicesFilters = {};

/** Filter-bar criteria in use; the date range counts once whichever ends are set. */
const countActiveFilters = ({ date, status, clientIds }: InvoicesFilters) =>
  [date?.preset || date?.from || date?.to, status, clientIds?.length].filter(Boolean).length;

export function InvoicesTable() {
  const { t } = useTranslation('invoices');
  const router = useRouter();
  const [filters, setFilters] = useState<InvoicesFilters>(EMPTY_FILTERS);
  const table = useDataTable<InvoicesListQuery['sortBy']>({
    defaultSortBy: 'issuedAt',
    externalFilters: filters,
  });
  const columns = useInvoicesColumns();

  const { date, ...listFilters } = filters;
  const { from: dateFrom, to: dateTo } = resolveDateRange(date ?? {}, true);
  const { data, isLoading, isPlaceholderData } = useInvoicesList({
    ...table.query,
    ...listFilters,
    dateFrom,
    dateTo,
  });
  const total = paginationOf(data)?.total;

  const open = (row: Invoice) => router.push(`/admin/invoices/${row.id}`);
  const setFilter = (patch: Partial<InvoicesFilters>) => setFilters({ ...filters, ...patch });

  return (
    <div className="flex flex-col gap-4">
      <FilterToolbar
        search={table.query.search}
        onSearch={table.tableProps.onSearch}
        searching={isPlaceholderData}
        activeFilters={countActiveFilters(filters)}
        onClearFilters={() => setFilters(EMPTY_FILTERS)}
        chips={<InvoicesFilterChips filters={filters} onChange={setFilter} />}
        total={total}
      />

      <DataTable<Invoice>
        {...table.tableProps}
        // Search lives in the filter bar above, not in the table.
        onSearch={undefined}
        rowKey="id"
        columns={columns}
        mobileRenderType="card"
        renderCard={(row) => <InvoiceRowCard row={row} onClick={() => open(row)} />}
        onRow={(row) => ({ onClick: () => open(row), className: 'cursor-pointer' })}
        dataSource={data?.items}
        loading={isLoading}
        total={total}
        // The filter bar above already shows the result count.
        showTotal={false}
        emptyText={t('empty')}
      />
    </div>
  );
}
