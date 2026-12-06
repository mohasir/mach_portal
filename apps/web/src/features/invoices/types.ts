import type { InvoicesListQuery } from '@repo/schemas';
import type { DateRangeValue } from '@/components/shared/FilterChips';
import type { RouterOutputs } from '@/lib/trpc/types';

export type Invoice = RouterOutputs['invoices']['list']['items'][number];
export type InvoiceDetail = RouterOutputs['invoices']['getById'];

/** Filter-bar state of the invoices list (search lives in the table's own query). */
export type InvoicesFilters = Pick<InvoicesListQuery, 'status' | 'clientIds'> & {
  date?: DateRangeValue;
};
