'use client';
import { Button, Form, Input } from 'antd';
import { useTranslation } from 'react-i18next';
import { BRAND_TEXT_MAX } from '@repo/schemas';
import { PhoneInput } from '@/components/shared/Inputs/PhoneInput';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { useBrandingForm } from '../hooks/useBrandingForm';
import { useOperatingCountry } from '../hooks/useOperatingCountry';
import type { ConsoleBranding } from '../types';

const DETAILS = ['legalName', 'taxId', 'address', 'email', 'phone', 'social'] as const;

export function BrandingForm({
  organizationId,
  organizationName,
  branding,
}: {
  organizationId: string;
  organizationName: string;
  branding: ConsoleBranding;
}) {
  const { t } = useTranslation('console');
  const operatingCountry = useOperatingCountry(organizationId);
  const { form, stored, unchanged, isPending, onFinish } = useBrandingForm(
    organizationId,
    branding,
    t('branding.saved'),
  );

  return (
    <Form form={form} layout="vertical" initialValues={stored} onFinish={onFinish}>
      <div className="flex flex-col gap-4">
        <WrapperCard title={t('branding.organization.title')}>
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Form.Item
              name="displayName"
              label={t('branding.organization.displayName')}
              className="sm:col-span-2"
            >
              <Input maxLength={BRAND_TEXT_MAX} placeholder={organizationName} />
            </Form.Item>
            {DETAILS.map((name) => (
              <Form.Item key={name} name={name} label={t(`branding.organization.${name}`)}>
                {name === 'phone' ? (
                  <PhoneInput defaultCountry={operatingCountry} />
                ) : (
                  <Input maxLength={BRAND_TEXT_MAX} />
                )}
              </Form.Item>
            ))}
          </div>
        </WrapperCard>

        <Button
          type="primary"
          htmlType="submit"
          loading={isPending}
          disabled={unchanged}
          className="w-full sm:w-auto sm:self-start"
        >
          {t('branding.save')}
        </Button>
      </div>
    </Form>
  );
}
