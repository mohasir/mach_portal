'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, type FormInstance } from 'antd';
import type { UpdateBrandingSectionInput } from '@repo/schemas';
import { useBrandingLogo, type BrandingAdapter } from '@/features/branding';
import { organizationScopedKey } from '@/features/tenant';
import { useApiError } from '@/lib/error/useApiError';
import { useTRPC, useTRPCClient } from '@/lib/trpc/client';

// The procedure takes no input, so the organization is part of the key: switching organization
// must never show the previous one's branding.
export function useOrganizationProfile(organizationId: string | undefined) {
  const trpc = useTRPC();
  const client = useTRPCClient();
  return useQuery({
    queryKey: organizationScopedKey(trpc.organizationProfile.get.queryKey(), organizationId),
    queryFn: () => client.organizationProfile.get.query(),
    enabled: !!organizationId,
  });
}

export function useOrganizationBrandingAdapter(): BrandingAdapter {
  const trpc = useTRPC();
  const qc = useQueryClient();
  // The sidebar names the organization from tenant.profile.
  const invalidate = () =>
    Promise.all([
      qc.invalidateQueries(trpc.organizationProfile.pathFilter()),
      qc.invalidateQueries(trpc.tenant.profile.queryFilter()),
    ]);
  const logo = useBrandingLogo('/api/uploads/organization/logo', invalidate);

  const useSave = (form: FormInstance, successMessage: string) => {
    const onError = useApiError(form);
    const { message } = App.useApp();
    const mutation = useMutation(
      trpc.organizationProfile.update.mutationOptions({
        onSuccess: () => {
          message.success(successMessage);
          return invalidate();
        },
        onError,
      }),
    );
    return {
      save: (input: UpdateBrandingSectionInput) => mutation.mutateAsync(input),
      isSaving: mutation.isPending,
    };
  };

  return { useSave, logo };
}
