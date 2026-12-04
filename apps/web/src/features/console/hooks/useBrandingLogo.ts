import { useMutation } from '@tanstack/react-query';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import { reportApiErrorCode } from '@/lib/error/useApiError';
import { useInvalidateConsole } from './useInvalidateConsole';

export function useBrandingLogo(organizationId: string) {
  const invalidate = useInvalidateConsole();
  const { message } = App.useApp();
  const { t } = useTranslation('console');
  const { t: tApi } = useTranslation('api');
  // Multipart goes to the Express route, not tRPC; AntD's uploader posts the file itself.
  const uploadUrl = `/api/uploads/branding/${organizationId}/logo`;

  const onUploadError = (errorCode: string | undefined) =>
    reportApiErrorCode(errorCode, tApi, message);

  const remove = useMutation({
    mutationFn: async () => {
      const response = await fetch(uploadUrl, { method: 'DELETE', credentials: 'include' });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { errorCode?: string };
        throw new Error(body.errorCode);
      }
    },
    onSuccess: () => {
      message.success(t('branding.logo.removed'));
      return invalidate();
    },
    onError: (error: Error) => onUploadError(error.message || undefined),
  });

  return {
    uploadUrl,
    onUploaded: () => {
      message.success(t('branding.logo.uploaded'));
      void invalidate();
    },
    onUploadError,
    removeLogo: () => remove.mutateAsync(),
    isRemoving: remove.isPending,
  };
}
