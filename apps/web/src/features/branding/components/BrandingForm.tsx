'use client';
import { Button, Form, Input } from 'antd';
import { useTranslation } from 'react-i18next';
import { BRAND_TEXT_MAX } from '@repo/schemas';
import { PhoneInput } from '@/components/shared/Inputs/PhoneInput';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { IDENTITY_FIELDS } from '../helpers';
import { useBrandingForm } from '../hooks/useBrandingForm';
import type { BrandingAdapter, BrandingData } from '../types';

const DETAILS = ['legalName', 'taxId', 'address', 'email', 'phone', 'social'] as const;

export function BrandingForm({
  branding,
  adapter,
  namePlaceholder,
  defaultCountry,
  readOnly,
}: {
  branding: BrandingData;
  adapter: BrandingAdapter;
  namePlaceholder: string;
  defaultCountry: string | null;
  readOnly?: boolean;
}) {
  const { t } = useTranslation('branding');
  const { form, stored, unchanged, isPending, onFinish } = useBrandingForm(
    adapter,
    branding,
    t('saved'),
    IDENTITY_FIELDS,
  );

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={stored}
      onFinish={onFinish}
      disabled={readOnly}
    >
      <div className="flex flex-col gap-4">
        <WrapperCard title={t('organization.title')}>
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Form.Item
              name="displayName"
              label={t('organization.displayName')}
              className="sm:col-span-2"
            >
              <Input maxLength={BRAND_TEXT_MAX} placeholder={namePlaceholder} />
            </Form.Item>
            {DETAILS.map((name) => (
              <Form.Item key={name} name={name} label={t(`organization.${name}`)}>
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
