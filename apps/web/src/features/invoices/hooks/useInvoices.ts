'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { InvoicesListQuery } from '@repo/schemas';
import { useTRPC } from '@/lib/trpc/client';

export function useInvoicesList(query: InvoicesListQuery) {
  const trpc = useTRPC();
  return useQuery({ ...trpc.invoices.list.queryOptions(query), placeholderData: keepPreviousData });
}

export function useInvoice(id: string) {
  const trpc = useTRPC();
  return useQuery(trpc.invoices.getById.queryOptions({ id }));
}
