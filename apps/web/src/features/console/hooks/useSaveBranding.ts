import { useMutation } from '@tanstack/react-query';
import { App, type FormInstance } from 'antd';
import type { ConsoleUpdateBrandingInput } from '@repo/schemas';
import { useApiError } from '@/lib/error/useApiError';
import { useTRPC } from '@/lib/trpc/client';
import { useInvalidateConsole } from './useInvalidateConsole';

export function useSaveBranding(form: FormInstance, successMessage: string) {
  const trpc = useTRPC();
  const invalidate = useInvalidateConsole();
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
    saveBranding: (input: ConsoleUpdateBrandingInput) => mutation.mutateAsync(input),
    isPending: mutation.isPending,
  };
}
