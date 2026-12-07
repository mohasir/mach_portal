import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTRPC } from '@/lib/trpc/client';
import { useApiError } from '@/lib/error/useApiError';
import type { ProductPayload } from '../helpers';

export function useProductMutations() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const onError = useApiError();
  const invalidate = () => qc.invalidateQueries(trpc.products.pathFilter());

  const create = useMutation(
    trpc.products.create.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const update = useMutation(
    trpc.products.update.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const duplicate = useMutation(
    trpc.products.duplicate.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const disable = useMutation(
    trpc.products.disable.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const enable = useMutation(
    trpc.products.enable.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const remove = useMutation(
    trpc.products.delete.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const reorder = useMutation(
    trpc.products.reorder.mutationOptions({ onSuccess: invalidate, onError }),
  );

  return {
    createProduct: (data: ProductPayload) => create.mutateAsync(data),
    updateProduct: (id: string, data: ProductPayload) => update.mutateAsync({ id, data }),
    duplicateProduct: (id: string) => duplicate.mutateAsync({ id }),
    disableProduct: (id: string) => disable.mutateAsync({ id }),
    enableProduct: (id: string) => enable.mutateAsync({ id }),
    deleteProduct: (id: string) => remove.mutateAsync({ id }),
    reorderProducts: (ids: string[]) => reorder.mutateAsync({ ids }),
    isPending: create.isPending || update.isPending,
    isDuplicating: duplicate.isPending,
  };
}
