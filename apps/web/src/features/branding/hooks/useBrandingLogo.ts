import { useMutation } from '@tanstack/react-query';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import { reportApiErrorCode } from '@/lib/error/useApiError';
import { deleteUpload } from '@/lib/uploads';
import type { BrandingLogoActions } from '../types';

export function useBrandingLogo(
  uploadUrl: string,
  invalidate: () => Promise<unknown>,
): BrandingLogoActions {
  const { message } = App.useApp();
  const { t } = useTranslation('branding');
  const { t: tApi } = useTranslation('api');

  const onUploadError = (errorCode: string | undefined) =>
    reportApiErrorCode(errorCode, tApi, message);

  const remove = useMutation({
    mutationFn: () => deleteUpload(uploadUrl),
    onSuccess: () => {
      message.success(t('logo.removed'));
      return invalidate();
    },
    onError: (error: Error) => onUploadError(error.message || undefined),
  });

  return {
    uploadUrl,
    onUploaded: () => {
      message.success(t('logo.uploaded'));
      void invalidate();
    },
    onUploadError,
    remove: () => remove.mutateAsync(),
    isRemoving: remove.isPending,
  };
}
