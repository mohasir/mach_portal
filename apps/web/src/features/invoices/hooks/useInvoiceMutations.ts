'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import type { CreateAndInvoiceInput } from '@repo/schemas';
import { useTRPC } from '@/lib/trpc/client';
import { useApiError } from '@/lib/error/useApiError';
import { openPdf } from '@/lib/pdf';

export function useVoidInvoice() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const onError = useApiError();
  const { message } = App.useApp();
  const { t } = useTranslation('invoices');

  const mutation = useMutation(
    trpc.invoices.void.mutationOptions({
      // Voiding frees the quote to be invoiced again, so its detail goes stale too.
      onSuccess: () => {
        message.success(t('void.done'));
        return Promise.all([
          qc.invalidateQueries(trpc.invoices.pathFilter()),
          qc.invalidateQueries(trpc.quotes.pathFilter()),
        ]);
      },
      onError,
    }),
  );

  return {
    voidInvoice: (id: string, reason: string) => mutation.mutateAsync({ id, reason }),
    isPending: mutation.isPending,
  };
}

// An invoice changes what the quote, its event and its payments show.
function useRefreshAfterInvoicing() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries(trpc.invoices.pathFilter()),
      qc.invalidateQueries(trpc.quotes.pathFilter()),
      qc.invalidateQueries(trpc.events.pathFilter()),
      qc.invalidateQueries(trpc.payments.pathFilter()),
    ]);
}

export function useGenerateInvoice() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const refresh = useRefreshAfterInvoicing();
  const onError = useApiError();
  const { message } = App.useApp();
  const { t } = useTranslation('invoices');

  const mutation = useMutation(
    trpc.invoices.create.mutationOptions({
      onSuccess: () => {
        message.success(t('generate.done'));
        return refresh();
      },
      // The method may have been deactivated since the sheet opened.
      onError: (error) => {
        onError(error);
        return qc.invalidateQueries(trpc.paymentMethods.options.queryFilter());
      },
    }),
  );

  return {
    generateInvoice: (quoteId: string, paymentMethodId?: string) =>
      mutation.mutateAsync({ quoteId, paymentMethodId }),
    isPending: mutation.isPending,
  };
}

export function useCreateAndInvoice() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const refresh = useRefreshAfterInvoicing();
  const onError = useApiError();
  const { message } = App.useApp();
  const { t } = useTranslation('invoices');

  const mutation = useMutation(
    trpc.invoices.createAndInvoice.mutationOptions({
      onSuccess: () => {
        message.success(t('createAndInvoice.done'));
        return refresh();
      },
      // The method may have been deactivated, or the setting changed, since the sheet opened.
      onError: (error) => {
        onError(error);
        return Promise.all([
          qc.invalidateQueries(trpc.paymentMethods.options.queryFilter()),
          qc.invalidateQueries(trpc.invoices.createOptions.queryFilter()),
        ]);
      },
    }),
  );

  return {
    createAndInvoice: (input: CreateAndInvoiceInput) => mutation.mutateAsync(input),
    isPending: mutation.isPending,
  };
}

function useInvoicePdfMutation(kind: 'generatePdf' | 'regeneratePdf') {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const onError = useApiError();
  const mutation = useMutation(
    trpc.invoices[kind].mutationOptions({
      onSuccess: (data) => {
        qc.invalidateQueries(trpc.invoices.pathFilter());
        if (data.pdfUrl) openPdf(data.pdfUrl, data.pdfGeneratedAt);
      },
      onError,
    }),
  );
  return {
    run: (id: string) => mutation.mutateAsync({ id }),
    isPending: mutation.isPending,
  };
}

export function useGenerateInvoicePdf() {
  const { run, isPending } = useInvoicePdfMutation('generatePdf');
  return { generatePdf: run, isPending };
}

export function useRegenerateInvoicePdf() {
  const { run, isPending } = useInvoicePdfMutation('regeneratePdf');
  return { regeneratePdf: run, isPending };
}
