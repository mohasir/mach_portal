'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import type { UpdateInvoiceSettingsInput } from '@repo/schemas';
import { useTRPC } from '@/lib/trpc/client';
import { useApiError } from '@/lib/error/useApiError';

export function useInvoiceSettings(enabled = true) {
  const trpc = useTRPC();
  return useQuery({ ...trpc.invoices.settings.queryOptions(), enabled });
}

/** What the "create and invoice" sheet needs: the settlement mode of the organization. */
export function useInvoiceCreateOptions(enabled: boolean) {
  const trpc = useTRPC();
  return useQuery({ ...trpc.invoices.createOptions.queryOptions(), enabled });
}

export function useUpdateInvoiceSettings() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const onError = useApiError();
  const { message } = App.useApp();
  const { t } = useTranslation('settings');

  const mutation = useMutation(
    trpc.invoices.updateSettings.mutationOptions({
      onSuccess: () => {
        message.success(t('saveSuccess'));
        return qc.invalidateQueries(trpc.invoices.pathFilter());
      },
      onError,
    }),
  );

  return {
    updateSettings: (data: UpdateInvoiceSettingsInput) => mutation.mutateAsync(data),
    isPending: mutation.isPending,
  };
}
