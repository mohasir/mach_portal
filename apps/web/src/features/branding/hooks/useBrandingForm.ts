'use client';
import { Form } from 'antd';
import { useIsFormUnchanged } from '@/lib/hooks/useIsFormUnchanged';
import { toBrandingFormValues, toBrandingInput, type BrandingFormValues } from '../helpers';
import type { BrandingAdapter, BrandingData } from '../types';

export function useBrandingForm(
  adapter: BrandingAdapter,
  branding: BrandingData,
  successMessage: string,
  section: Parameters<typeof toBrandingInput>[1],
) {
  const [form] = Form.useForm<BrandingFormValues>();
  const stored = toBrandingFormValues(branding);
  const unchanged = useIsFormUnchanged(form, stored);
  const { save, isSaving } = adapter.useSave(form, successMessage);

  const onFinish = async (values: Partial<BrandingFormValues>) => {
    try {
      const saved = await save(toBrandingInput(values, section));
      // The server trims, so the form takes what was stored.
      form.setFieldsValue(toBrandingFormValues(saved));
    } catch {
      // Surfaced by useApiError.
    }
  };

  return { form, stored, unchanged, isPending: isSaving, onFinish };
}
