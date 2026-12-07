import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/lib/trpc/client';

export function useCatalog() {
  const trpc = useTRPC();
  return useQuery(trpc.products.catalog.queryOptions({ includeInactive: true }));
}

/**
 * Inactive and deleted rows included: quotes and events keep reading what they already hold. What
 * may still be chosen is decided where it is offered.
 */
export function useFullCatalog() {
  const trpc = useTRPC();
  return useQuery(
    trpc.products.catalog.queryOptions({ includeInactive: true, includeDeleted: true }),
  );
}

export function useProduct(id: string) {
  const { data, ...rest } = useCatalog();
  return { data: data?.find((p) => p.id === id), ...rest };
}
