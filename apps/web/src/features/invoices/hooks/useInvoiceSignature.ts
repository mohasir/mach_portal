'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import { reportApiErrorCode } from '@/lib/error/useApiError';
import { useTRPC } from '@/lib/trpc/client';
import { deleteUpload } from '@/lib/uploads';

const UPLOAD_URL = '/api/uploads/invoices/signature';

export function useInvoiceSignature() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { message } = App.useApp();
  const { t } = useTranslation('invoices');
  const { t: tApi } = useTranslation('api');

  const refresh = () => qc.invalidateQueries(trpc.invoices.settings.queryFilter());
  const onUploadError = (errorCode: string | undefined) =>
    reportApiErrorCode(errorCode, tApi, message);

  const remove = useMutation({
    mutationFn: () => deleteUpload(UPLOAD_URL),
    onSuccess: () => {
      message.success(t('settings.signature.removed'));
      return refresh();
    },
    onError: (error: Error) => onUploadError(error.message || undefined),
  });

  return {
    uploadUrl: UPLOAD_URL,
    onUploaded: () => {
      message.success(t('settings.signature.uploaded'));
      void refresh();
    },
    onUploadError,
    removeSignature: () => remove.mutateAsync(),
    isRemoving: remove.isPending,
  };
}
