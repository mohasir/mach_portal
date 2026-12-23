import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import { reportApiErrorCode } from '@/lib/error/useApiError';

// The file goes straight to the Express route, not through tRPC's JSON contract.
export function useTaskImageUpload() {
  const { message } = App.useApp();
  const { t: tApi } = useTranslation('api');

  return async (file: File): Promise<string | null> => {
    const body = new FormData();
    body.append('file', file);
    try {
      const res = await fetch('/api/uploads/task-images', {
        method: 'POST',
        body,
        credentials: 'include',
      });
      const json = (await res.json().catch(() => ({}))) as { url?: string; errorCode?: string };
      if (!res.ok || !json.url) {
        reportApiErrorCode(json.errorCode, tApi, message);
        return null;
      }
      return json.url;
    } catch {
      reportApiErrorCode(null, tApi, message);
      return null;
    }
  };
}
