'use client';
import { useState, type ComponentProps } from 'react';
import { Collapse, Form, Input, InputNumber, Select, Switch, type FormInstance } from 'antd';
import { useTranslation } from 'react-i18next';
import { useCatalogVocabulary } from '@/features/tenant/hooks/useCatalogVocabulary';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { BILLING_PERIODS } from '@repo/schemas';
import {
  LONG_DESCRIPTION_MAX,
  SHORT_DESCRIPTION_MAX,
  SKU_MAX,
  type PriceTierInput,
} from '@repo/schemas';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';
import { MoneyInput } from '@/components/shared/Inputs/MoneyInput';
import { RichTextEditor } from '@/components/shared/RichTextEditor';
import { SwitchRow } from '@/components/shared/Inputs/SwitchRow';
import { CategorySelect } from '@/features/product-categories';
import { UnitSelect, useUnitOptions } from '@/features/units-of-measure';
import { useConfig } from '@/features/settings';
import { useCan } from '@/lib/auth/useCan';
import { useFeature } from '@/lib/auth/useFeature';
import { maxLengthValidator } from '@/lib/format/markdown';
import {
  buildProductPayload,
  costFieldMode,
  hasAdvancedFieldError,
  ONE_OFF,
  taxFormValues,
  type ProductFormValues,
  type ProductPayload,
} from '../helpers';

const ADVANCED_KEY = 'advanced';

interface ProductFormProps {
  form: FormInstance<ProductFormValues>;
  initialValues?: Partial<ProductFormValues>;
  /** The product's unit when editing, offered even if it was deactivated later. */
  currentUnit?: ComponentProps<typeof UnitSelect>['current'];
  /** The product's category when editing, offered even if it was deactivated later. */
  currentCategory?: ComponentProps<typeof CategorySelect>['current'];
  tiers?: PriceTierInput[];
  onSubmit: (values: ProductPayload) => Promise<void> | void;
}

export function ProductForm({
  form,
  initialValues,
  currentUnit,
  currentCategory,
  tiers = [],
  onSubmit,
}: ProductFormProps) {
  const { t } = useTranslation('catalog');
  const vocabulary = useCatalogVocabulary();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const priceTiersEnabled = useFeature('priceTiers');
  const unitsEnabled = useFeature('unitsOfMeasure');
  const recurringEnabled = useFeature('recurringServices');
  const can = useCan();
  const costMode = costFieldMode({
    canRead: can({ [RESOURCES.PRODUCT_COST]: [ACTIONS.READ] }),
    canUpdate: can({ [RESOURCES.PRODUCT_COST]: [ACTIONS.UPDATE] }),
  });
  const { data: units = [] } = useUnitOptions();
  const { data: config } = useConfig();
  const taxExempt = Form.useWatch('taxExempt', form) ?? initialValues?.taxExempt ?? false;
  const uomId = Form.useWatch('uomId', form) ?? initialValues?.uomId;
  const unit =
    units.find((u) => u.id === uomId) ?? (currentUnit?.id === uomId ? currentUnit : undefined);

  const handleFinish = (values: ProductFormValues) =>
    onSubmit(
      buildProductPayload(values, {
        tiers,
        priceTiersEnabled,
        unitsEnabled,
        costMode,
        recurringEnabled,
      }),
    );

  return (
    <Form
      // The organization rate prefills a new product, so the form waits for it.
      key={config ? 'ready' : 'loading'}
      form={form}
      layout="vertical"
      initialValues={{
        isPremium: false,
        minQuantity: 1,
        billingPeriod: ONE_OFF,
        ...taxFormValues(undefined, config?.appSettings.defaultTaxRate),
        ...initialValues,
      }}
      onFinish={handleFinish}
      onFinishFailed={({ errorFields }) => {
        if (hasAdvancedFieldError(errorFields)) setAdvancedOpen(true);
      }}
      requiredMark={false}
    >
      <Form.Item
        name="name"
        label={<FieldLabel title={t('product.form.name')} required />}
        rules={[{ required: true, message: t('validation.nameRequired') }, { max: 120 }]}
      >
        <Input placeholder={t('product.form.namePlaceholder', vocabulary)} />
      </Form.Item>

      <Form.Item
        name="shortDescription"
        label={<FieldLabel title={t('product.form.shortDescription')} />}
        rules={[
          {
            validator: maxLengthValidator(
              SHORT_DESCRIPTION_MAX,
              t('validation.shortDescriptionTooLong', { max: SHORT_DESCRIPTION_MAX }),
            ),
          },
        ]}
      >
        <RichTextEditor
          maxLength={SHORT_DESCRIPTION_MAX}
          aria-label={t('product.form.shortDescription')}
          placeholder={t('product.form.shortDescriptionPlaceholder')}
        />
      </Form.Item>

      <Form.Item name="categoryId" label={<FieldLabel title={t('product.form.category')} />}>
        <CategorySelect
          current={currentCategory}
          placeholder={t('product.form.categoryPlaceholder')}
        />
      </Form.Item>

      {unitsEnabled && (
        <Form.Item
          name="uomId"
          label={<FieldLabel title={t('product.form.unit')} required />}
          extra={t('product.form.unitCaption', vocabulary)}
          rules={[{ required: true, message: t('validation.unitRequired') }]}
        >
          <UnitSelect current={currentUnit} placeholder={t('product.form.unitPlaceholder')} />
        </Form.Item>
      )}

      {recurringEnabled && (
        <Form.Item
          name="billingPeriod"
          label={<FieldLabel title={t('product.form.billingPeriod')} />}
          extra={t('product.form.billingPeriodCaption', vocabulary)}
        >
          <Select
            options={[ONE_OFF, ...BILLING_PERIODS].map((value) => ({
              value,
              label: t(`product.billingPeriods.${value}`),
            }))}
          />
        </Form.Item>
      )}

      <Form.Item
        name="price"
        label={<FieldLabel title={t('product.form.price')} />}
        extra={t('product.form.priceCaption', vocabulary)}
        rules={[{ type: 'number', min: 0, message: t('validation.priceInvalid') }]}
      >
        <MoneyInput min={0} step={5} className="w-full" placeholder="0.00" />
      </Form.Item>

      <Collapse
        ghost
        activeKey={advancedOpen ? [ADVANCED_KEY] : []}
        onChange={(keys) => setAdvancedOpen(keys.includes(ADVANCED_KEY))}
        classNames={{ header: 'px-0', body: 'px-0' }}
        items={[
          {
            key: ADVANCED_KEY,
            label: <span className="font-medium">{t('product.form.advanced')}</span>,
            // Kept mounted so its values are submitted and validated while closed.
            forceRender: true,
            children: (
              <>
                <Form.Item
                  name="longDescription"
                  label={<FieldLabel title={t('product.form.longDescription')} />}
                  rules={[
                    {
                      validator: maxLengthValidator(
                        LONG_DESCRIPTION_MAX,
                        t('validation.longDescriptionTooLong', { max: LONG_DESCRIPTION_MAX }),
                      ),
                    },
                  ]}
                >
                  <RichTextEditor
                    size="tall"
                    maxLength={LONG_DESCRIPTION_MAX}
                    aria-label={t('product.form.longDescription')}
                    placeholder={t('product.form.longDescriptionPlaceholder', vocabulary)}
                  />
                </Form.Item>

                <Form.Item
                  name="sku"
                  label={<FieldLabel title={t('product.form.sku')} />}
                  rules={[{ max: SKU_MAX, message: t('validation.skuInvalid') }]}
                >
                  <Input maxLength={SKU_MAX} placeholder={t('product.form.skuPlaceholder')} />
                </Form.Item>

                <Form.Item
                  name="minQuantity"
                  label={<FieldLabel title={t('product.form.minQuantity')} required />}
                  extra={t('product.form.minQuantityCaption', vocabulary)}
                  rules={[
                    { required: true, message: t('validation.minQuantityInvalid') },
                    { type: 'number', min: 1, message: t('validation.minQuantityInvalid') },
                  ]}
                >
                  <InputNumber min={1} precision={0} className="w-full" suffix={unit?.code} />
                </Form.Item>

                {costMode !== 'hidden' && (
                  <Form.Item
                    name="cost"
                    label={<FieldLabel title={t('product.form.cost')} />}
                    extra={t('product.form.costCaption')}
                    rules={[{ type: 'number', min: 0, message: t('validation.costInvalid') }]}
                  >
                    <MoneyInput
                      min={0}
                      step={5}
                      className="w-full"
                      placeholder="0.00"
                      disabled={costMode === 'read'}
                    />
                  </Form.Item>
                )}

                <SwitchRow
                  className="mb-4"
                  title={t('product.form.taxExempt')}
                  caption={t('product.form.taxExemptCaption')}
                  control={
                    <Form.Item name="taxExempt" valuePropName="checked" noStyle>
                      <Switch />
                    </Form.Item>
                  }
                />

                {!taxExempt && (
                  <Form.Item
                    name="taxRatePercent"
                    label={<FieldLabel title={t('product.form.taxRate')} />}
                    extra={t('product.form.taxRateCaption', vocabulary)}
                    rules={[
                      { type: 'number', min: 0, max: 100, message: t('validation.taxRateInvalid') },
                    ]}
                  >
                    <InputNumber
                      min={0}
                      max={100}
                      step={0.001}
                      precision={3}
                      suffix="%"
                      className="w-full"
                    />
                  </Form.Item>
                )}

                <SwitchRow
                  title={t('product.form.isPremium')}
                  control={
                    <Form.Item name="isPremium" valuePropName="checked" noStyle>
                      <Switch />
                    </Form.Item>
                  }
                />
              </>
            ),
          },
        ]}
      />
    </Form>
  );
}
