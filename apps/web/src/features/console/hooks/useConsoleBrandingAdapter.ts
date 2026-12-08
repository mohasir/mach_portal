import { useMutation } from '@tanstack/react-query';
import { App, type FormInstance } from 'antd';
import type { UpdateBrandingSectionInput } from '@repo/schemas';
import { useBrandingLogo, type BrandingAdapter } from '@/features/branding';
import { useApiError } from '@/lib/error/useApiError';
import { useTRPC } from '@/lib/trpc/client';
import { useInvalidateConsole } from './useInvalidateConsole';

export function useConsoleBrandingAdapter(organizationId: string): BrandingAdapter {
  const trpc = useTRPC();
  const invalidate = useInvalidateConsole();
  // Multipart goes to the Express route, not tRPC; AntD's uploader posts the file itself.
  const logo = useBrandingLogo(`/api/uploads/branding/${organizationId}/logo`, invalidate);

  const useSave = (form: FormInstance, successMessage: string) => {
    const onError = useApiError(form);
    const { message } = App.useApp();
    const mutation = useMutation(
      trpc.console.branding.update.mutationOptions({
        onSuccess: () => {
          message.success(successMessage);
          return invalidate();
        },
        onError,
      }),
    );
    return {
      save: (input: UpdateBrandingSectionInput) =>
        mutation.mutateAsync({ organizationId, ...input }),
      isSaving: mutation.isPending,
    };
  };

  return { useSave, logo };
}
