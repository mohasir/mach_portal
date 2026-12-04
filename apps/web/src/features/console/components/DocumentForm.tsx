'use client';
import { Button, Form, Input, Radio } from 'antd';
import { useTranslation } from 'react-i18next';
import {
  BRAND_DEFAULT_COLORS,
  BRAND_FOOTER_LINE_MAX,
  BRAND_LOCALES,
  BRAND_TITLE_MAX,
} from '@repo/schemas';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { useBrandingForm } from '../hooks/useBrandingForm';
import type { ConsoleBranding } from '../types';
import { BrandingColorInput } from './BrandingColorInput';
import { BrandingContactList } from './BrandingContactList';

const COLORS = ['colorPrimary', 'colorOnPrimary', 'colorTableRowBand', 'colorMutedText'] as const;

export function DocumentForm({
  organizationId,
  branding,
}: {
  organizationId: string;
  branding: ConsoleBranding;
}) {
  const { t } = useTranslation('console');
  const { form, stored, unchanged, isPending, onFinish } = useBrandingForm(
    organizationId,
    branding,
    t('branding.document.saved'),
  );

  return (
    <Form form={form} name="document" layout="vertical" initialValues={stored} onFinish={onFinish}>
      <div className="flex flex-col gap-4">
        <WrapperCard title={t('branding.document.title')}>
          <Form.Item name="locale" label={t('branding.document.locale')}>
            <Radio.Group
              optionType="button"
              buttonStyle="solid"
              options={BRAND_LOCALES.map((value) => ({
                value,
                label: t(`branding.locales.${value}`),
              }))}
            />
          </Form.Item>
          <Form.Item
            name="title"
            label={
              <FieldLabel
                title={t('branding.document.heading')}
                caption={t('branding.document.headingCaption')}
              />
            }
            className="mb-0"
          >
            <Input maxLength={BRAND_TITLE_MAX} />
          </Form.Item>
        </WrapperCard>

        <WrapperCard title={t('branding.colors.title')}>
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            {COLORS.map((name) => (
              <Form.Item key={name} name={name} label={t(`branding.colors.${name}`)}>
                <BrandingColorInput fallback={BRAND_DEFAULT_COLORS[name]} />
              </Form.Item>
            ))}
          </div>
        </WrapperCard>

        <WrapperCard title={t('branding.footer.title')}>
          <Form.Item name="footerTitle" label={t('branding.footer.heading')}>
            <Input maxLength={BRAND_FOOTER_LINE_MAX} />
          </Form.Item>
          <Form.Item name="footerSubtitle" label={t('branding.footer.subtitle')}>
            <Input maxLength={BRAND_FOOTER_LINE_MAX} />
          </Form.Item>
          <BrandingContactList />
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
