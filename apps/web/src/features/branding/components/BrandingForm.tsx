'use client';
import type { ReactNode } from 'react';
import { Button, Form, Input, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { BRAND_TEXT_MAX } from '@repo/schemas';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { NAME_FIELDS } from '../helpers';
import { useBrandingForm } from '../hooks/useBrandingForm';
import type { BrandingAdapter, BrandingData } from '../types';

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      {label}
      <div className="sm:w-72">{children}</div>
    </div>
  );
}

export function BrandingForm({
  branding,
  adapter,
  namePlaceholder,
  identifier,
  readOnly,
}: {
  branding: BrandingData;
  adapter: BrandingAdapter;
  namePlaceholder: string;
  identifier?: string;
  readOnly?: boolean;
}) {
  const { t } = useTranslation('branding');
  const { form, stored, unchanged, isPending, onFinish } = useBrandingForm(
    adapter,
    branding,
    t('saved'),
    NAME_FIELDS,
  );

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={stored}
      onFinish={onFinish}
      disabled={readOnly}
    >
      <WrapperCard title={t('organization.title')} caption={t('organization.caption')}>
        {identifier && (
          <Row
            label={
              <FieldLabel
                title={t('organization.identifier')}
                caption={t('organization.identifierCaption')}
              />
            }
          >
            <Typography.Text className="block sm:text-right">{identifier}</Typography.Text>
          </Row>
        )}
        <Row
          label={
            <FieldLabel
              title={t('organization.displayName')}
              caption={t('organization.displayNameCaption')}
            />
          }
        >
          <Form.Item name="displayName" className="mb-0">
            <Input maxLength={BRAND_TEXT_MAX} placeholder={namePlaceholder} />
          </Form.Item>
        </Row>
        <div className="flex items-center justify-between gap-4 pt-3">
          {readOnly ? (
            <Typography.Text type="secondary" className="text-sm">
              {t('organization.readOnlyNote')}
            </Typography.Text>
          ) : (
            <>
              <span />
              <Button type="primary" htmlType="submit" loading={isPending} disabled={unchanged}>
                {t('save')}
              </Button>
            </>
          )}
        </div>
      </WrapperCard>
    </Form>
  );
}
