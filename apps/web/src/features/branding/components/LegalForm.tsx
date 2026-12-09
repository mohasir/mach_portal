'use client';
import { Button, Form, Input } from 'antd';
import { useTranslation } from 'react-i18next';
import { BRAND_TEXT_MAX } from '@repo/schemas';
import { PhoneInput } from '@/components/shared/Inputs/PhoneInput';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { LEGAL_FIELDS } from '../helpers';
import { useBrandingForm } from '../hooks/useBrandingForm';
import type { BrandingAdapter, BrandingData } from '../types';

export function LegalForm({
  branding,
  adapter,
  defaultCountry,
  readOnly,
}: {
  branding: BrandingData;
  adapter: BrandingAdapter;
  defaultCountry: string | null;
  readOnly?: boolean;
}) {
  const { t } = useTranslation('branding');
  const { form, stored, unchanged, isPending, onFinish } = useBrandingForm(
    adapter,
    branding,
    t('legal.saved'),
    LEGAL_FIELDS,
  );

  return (
    <Form
      form={form}
      name="legal"
      layout="vertical"
      initialValues={stored}
      onFinish={onFinish}
      disabled={readOnly}
    >
      <div className="flex flex-col gap-4">
        <WrapperCard title={t('legal.title')}>
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            {LEGAL_FIELDS.map((name) => (
              <Form.Item key={name} name={name} label={t(`legal.${name}`)}>
                {name === 'phone' ? (
                  <PhoneInput defaultCountry={defaultCountry} />
                ) : (
                  <Input maxLength={BRAND_TEXT_MAX} />
                )}
              </Form.Item>
            ))}
          </div>
        </WrapperCard>

        {!readOnly && (
          <Button
            type="primary"
            htmlType="submit"
            loading={isPending}
            disabled={unchanged}
            className="w-full sm:w-auto sm:self-start"
          >
            {t('save')}
          </Button>
        )}
      </div>
    </Form>
  );
}
