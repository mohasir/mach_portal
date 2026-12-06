'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import type { RegisterPaymentInput } from '@repo/schemas';
import { useTRPC } from '@/lib/trpc/client';
import { useApiError, reportApiErrorCode } from '@/lib/error/useApiError';

// A payment shows up on the payments page, its quote and the event of that quote.
function useRefreshPayments() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries(trpc.payments.pathFilter()),
      qc.invalidateQueries(trpc.quotes.pathFilter()),
      qc.invalidateQueries(trpc.events.pathFilter()),
    ]);
}

export function useRegisterPayment() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const refresh = useRefreshPayments();
  const onError = useApiError();
  const { message } = App.useApp();
  const { t } = useTranslation('payments');

  const mutation = useMutation(
    trpc.payments.register.mutationOptions({
      onSuccess: () => {
        message.success(t('quote.registered'));
        return refresh();
      },
      // The methods, the balance or the stage of the quote may be what went stale.
      onError: (error) => {
        onError(error);
        return Promise.all([
          qc.invalidateQueries(trpc.paymentMethods.options.queryFilter()),
          qc.invalidateQueries(trpc.payments.forQuote.pathFilter()),
        ]);
      },
    }),
  );

  return {
    registerPayment: (quoteId: string, data: RegisterPaymentInput) =>
      mutation.mutateAsync({ quoteId, data }),
    isPending: mutation.isPending,
  };
}

export function useRemovePayment() {
  const trpc = useTRPC();
  const refresh = useRefreshPayments();
  const onError = useApiError();
  const { message } = App.useApp();
  const { t } = useTranslation('payments');

  const mutation = useMutation(
    trpc.payments.remove.mutationOptions({
      onSuccess: () => {
        message.success(t('quote.removed'));
        return refresh();
      },
      onError,
    }),
  );

  return {
    removePayment: (quoteId: string, paymentId: string) =>
      mutation.mutateAsync({ quoteId, paymentId }),
  };
}

export function useRemovePaymentAttachment() {
  const trpc = useTRPC();
  const refresh = useRefreshPayments();
  const onError = useApiError();
  const { message } = App.useApp();
  const { t } = useTranslation('payments');

  const mutation = useMutation(
    trpc.payments.removeAttachment.mutationOptions({
      onSuccess: () => {
        message.success(t('quote.attachments.removed'));
        return refresh();
      },
      onError,
    }),
  );

  return {
    removeAttachment: (quoteId: string, attachmentId: string) =>
      mutation.mutateAsync({ quoteId, attachmentId }),
  };
}

export function useUploadPaymentAttachment() {
  const refresh = useRefreshPayments();
  const { message } = App.useApp();
  const { t } = useTranslation('payments');
  const { t: tApi } = useTranslation('api');

  return {
    // The file never touches tRPC's JSON contract — AntD's own uploader POSTs
    // it straight to this Express route, which gives real per-file upload
    // progress (percent, time left) for free; fetch() can't report that.
    uploadUrl: (paymentId: string) => `/api/uploads/payments/${paymentId}/attachments`,
    onUploaded: () => {
      message.success(t('quote.attachments.uploaded'));
      void refresh();
    },
    onUploadError: (errorCode: string | undefined) => reportApiErrorCode(errorCode, tApi, message),
  };
}
