import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreatePaymentMethodInput, UpdatePaymentMethodInput } from '@repo/schemas';
import { getApiErrorCode } from '@/lib/error/apiErrorCode';
import { useApiError } from '@/lib/error/useApiError';
import { useTRPC } from '@/lib/trpc/client';

export const PAYMENT_METHOD_NAME_TAKEN = 'PAYMENT_METHOD_NAME_TAKEN';

export function usePaymentMethodsList() {
  const trpc = useTRPC();
  return useQuery(trpc.paymentMethods.list.queryOptions());
}

/** Methods to choose from; also allowed to whoever handles payments. */
export function usePaymentMethodOptions({
  includeInactive = false,
  enabled = true,
}: { includeInactive?: boolean; enabled?: boolean } = {}) {
  const trpc = useTRPC();
  return useQuery({ ...trpc.paymentMethods.options.queryOptions({ includeInactive }), enabled });
}

function useInvalidatePaymentMethods() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries(trpc.paymentMethods.list.queryFilter()),
      qc.invalidateQueries(trpc.paymentMethods.options.queryFilter()),
    ]);
}

// A taken name is shown on the form field, so it gets no toast.
function useSaveError() {
  const report = useApiError();
  return (error: unknown) => {
    if (getApiErrorCode(error) !== PAYMENT_METHOD_NAME_TAKEN) report(error);
  };
}

export function useCreatePaymentMethod() {
  const trpc = useTRPC();
  const invalidate = useInvalidatePaymentMethods();
  const onError = useSaveError();
  const mutation = useMutation(
    trpc.paymentMethods.create.mutationOptions({ onSuccess: invalidate, onError }),
  );
  return {
    createPaymentMethod: (data: CreatePaymentMethodInput) => mutation.mutateAsync(data),
    isPending: mutation.isPending,
  };
}

export function useUpdatePaymentMethod() {
  const trpc = useTRPC();
  const invalidate = useInvalidatePaymentMethods();
  const onError = useSaveError();
  const mutation = useMutation(
    trpc.paymentMethods.update.mutationOptions({ onSuccess: invalidate, onError }),
  );
  return {
    updatePaymentMethod: (id: string, data: UpdatePaymentMethodInput) =>
      mutation.mutateAsync({ id, data }),
    isPending: mutation.isPending,
  };
}

export function useTogglePaymentMethodActive() {
  const trpc = useTRPC();
  const invalidate = useInvalidatePaymentMethods();
  const onError = useApiError();
  const disable = useMutation(
    trpc.paymentMethods.disable.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const enable = useMutation(
    trpc.paymentMethods.enable.mutationOptions({ onSuccess: invalidate, onError }),
  );
  return {
    toggleActive: (id: string, isActive: boolean) =>
      (isActive ? enable : disable).mutateAsync({ id }),
    isPending: disable.isPending || enable.isPending,
  };
}

export function useReorderPaymentMethods() {
  const trpc = useTRPC();
  const invalidate = useInvalidatePaymentMethods();
  const onError = useApiError();
  // Refetched on failure too: a rejected order means the list on screen is stale.
  const mutation = useMutation(
    trpc.paymentMethods.reorder.mutationOptions({ onSettled: invalidate, onError }),
  );
  return {
    reorder: (ids: string[]) => mutation.mutate({ ids }),
    isPending: mutation.isPending,
  };
}
