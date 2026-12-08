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
import { DOCUMENT_FIELDS } from '../helpers';
import { useBrandingForm } from '../hooks/useBrandingForm';
import type { BrandingAdapter, BrandingData } from '../types';
import { BrandingColorInput } from './BrandingColorInput';
import { BrandingContactList } from './BrandingContactList';

const COLORS = ['colorPrimary', 'colorOnPrimary', 'colorTableRowBand', 'colorMutedText'] as const;

export function DocumentForm({
  branding,
  adapter,
  readOnly,
}: {
  branding: BrandingData;
  adapter: BrandingAdapter;
  readOnly?: boolean;
}) {
  const { t } = useTranslation('branding');
  const { form, stored, unchanged, isPending, onFinish } = useBrandingForm(
    adapter,
    branding,
    t('document.saved'),
    DOCUMENT_FIELDS,
  );

  return (
    <Form
      form={form}
      name="document"
      layout="vertical"
      initialValues={stored}
      onFinish={onFinish}
      disabled={readOnly}
    >
      <div className="flex flex-col gap-4">
        <WrapperCard title={t('document.title')}>
          <Form.Item name="locale" label={t('document.locale')}>
            <Radio.Group
              optionType="button"
              buttonStyle="solid"
              options={BRAND_LOCALES.map((value) => ({
                value,
                label: t(`locales.${value}`),
              }))}
            />
          </Form.Item>
          <Form.Item
            name="title"
            label={
              <FieldLabel title={t('document.heading')} caption={t('document.headingCaption')} />
            }
            className="mb-0"
          >
            <Input maxLength={BRAND_TITLE_MAX} />
          </Form.Item>
        </WrapperCard>

        <WrapperCard title={t('colors.title')}>
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            {COLORS.map((name) => (
              <Form.Item key={name} name={name} label={t(`colors.${name}`)}>
                <BrandingColorInput fallback={BRAND_DEFAULT_COLORS[name]} />
              </Form.Item>
            ))}
          </div>
        </WrapperCard>

        <WrapperCard title={t('footer.title')}>
          <Form.Item name="footerTitle" label={t('footer.heading')}>
            <Input maxLength={BRAND_FOOTER_LINE_MAX} />
          </Form.Item>
          <Form.Item name="footerSubtitle" label={t('footer.subtitle')}>
            <Input maxLength={BRAND_FOOTER_LINE_MAX} />
          </Form.Item>
          <BrandingContactList />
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
