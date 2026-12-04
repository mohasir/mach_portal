'use client';
import { Form } from 'antd';
import { useIsFormUnchanged } from '@/lib/hooks/useIsFormUnchanged';
import { mergeBrandingInput, toBrandingFormValues, type BrandingFormValues } from '../helpers';
import type { ConsoleBranding } from '../types';
import { useSaveBranding } from './useSaveBranding';

export function useBrandingForm(
  organizationId: string,
  branding: ConsoleBranding,
  successMessage: string,
) {
  const [form] = Form.useForm<BrandingFormValues>();
  const stored = toBrandingFormValues(branding);
  const unchanged = useIsFormUnchanged(form, stored);
  const { saveBranding, isPending } = useSaveBranding(form, successMessage);

  const onFinish = async (values: Partial<BrandingFormValues>) => {
    try {
      const saved = await saveBranding(mergeBrandingInput(organizationId, branding, values));
      // The server trims, so the form takes what was stored.
      form.setFieldsValue(toBrandingFormValues(saved));
    } catch {
      // Surfaced by useApiError.
    }
  };

  return { form, stored, unchanged, isPending, onFinish };
}
