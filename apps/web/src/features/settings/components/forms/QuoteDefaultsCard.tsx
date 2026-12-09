'use client';
import { Button, Form, InputNumber, Select, Skeleton, Switch } from 'antd';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { CURRENCY_OPTIONS } from '../../contants';
import { FieldRow } from '@/components/shared/Inputs/FieldRow';
import { SwitchRow } from '@/components/shared/Inputs/SwitchRow';
import { Feature } from '@/lib/auth/Feature';
import { useCan } from '@/lib/auth/useCan';
import { useIsFormUnchanged } from '@/lib/hooks/useIsFormUnchanged';
import { useConfig } from '../../hooks/useConfig';
import { useUpdateQuoteDefaults } from '../../hooks/useUpdateQuoteDefaults';
import {
  toQuoteDefaultsFormValues,
  toQuoteDefaultsUpdateInput,
  withStoredValues,
  type QuoteDefaultsFormValues,
} from '../../helpers';
import { WrapperCard } from '@/components/shared/WrapperCard';

export function QuoteDefaultsCard() {
  const { t } = useTranslation('settings');
  const can = useCan();
  const { data, isLoading } = useConfig();
  const { updateQuoteDefaults, isPending } = useUpdateQuoteDefaults();
  const [form] = Form.useForm<QuoteDefaultsFormValues>();
  const initialValues = data ? toQuoteDefaultsFormValues(data) : undefined;
  const unchanged = useIsFormUnchanged(form, initialValues);

  if (!can({ [RESOURCES.QUOTE_DEFAULTS]: [ACTIONS.VIEW] })) return null;
  if (isLoading || !data) return <Skeleton active paragraph={{ rows: 5 }} />;

  const canEdit = can({ [RESOURCES.QUOTE_DEFAULTS]: [ACTIONS.UPDATE] });
  const minSeqStart = data.lastUsedSeq + 1;
  const onFinish = (values: QuoteDefaultsFormValues) => {
    void updateQuoteDefaults(toQuoteDefaultsUpdateInput(withStoredValues(initialValues!, values)));
  };

  return (
    <WrapperCard title={t('quoteDefaults.title')}>
      <Form
        key={JSON.stringify(initialValues)}
        form={form}
        layout="vertical"
        initialValues={initialValues}
        onFinish={onFinish}
        disabled={!canEdit}
      >
        <SwitchRow
          title={t('quoteDefaults.requireDeposit')}
          caption={t('quoteDefaults.requireDepositCaption')}
          control={
            <Form.Item name="requireDeposit" valuePropName="checked" noStyle>
              <Switch />
            </Form.Item>
          }
        />

        <Form.Item
          noStyle
          shouldUpdate={(prev, next) => prev.requireDeposit !== next.requireDeposit}
        >
          {({ getFieldValue }) =>
            getFieldValue('requireDeposit') && (
              <FieldRow
                title={t('quoteDefaults.depositRate')}
                caption={t('quoteDefaults.depositRateCaption')}
                required
              >
                <Form.Item
                  name="depositRatePercent"
                  className="mb-0"
                  rules={[{ required: true, message: t('validation.depositRateInvalid') }]}
                >
                  <InputNumber
                    min={0}
                    max={100}
                    step={1}
                    precision={0}
                    suffix="%"
                    className="w-full"
                  />
                </Form.Item>
              </FieldRow>
            )
          }
        </Form.Item>

        <FieldRow
          title={t('quoteDefaults.quoteValidityMonths')}
          caption={t('quoteDefaults.quoteValidityMonthsCaption')}
          required
        >
          <Form.Item
            name="quoteValidityMonths"
            className="mb-0"
            rules={[{ required: true, message: t('validation.quoteValidityInvalid') }]}
          >
            <InputNumber min={1} className="w-full" suffix={t('quoteDefaults.months')} />
          </Form.Item>
        </FieldRow>

        <FieldRow
          title={t('quoteDefaults.quoteSeqStart')}
          caption={t('quoteDefaults.quoteSeqStartCaption')}
          required
        >
          <Form.Item
            name="quoteSeqStart"
            className="mb-0"
            extra={t('quoteDefaults.lastUsedSeqHint', { seq: data.lastUsedSeq })}
            rules={[{ required: true, message: t('validation.quoteSeqStartInvalid') }]}
          >
            <InputNumber min={minSeqStart} className="w-full" />
          </Form.Item>
        </FieldRow>

        <FieldRow
          title={t('quoteDefaults.currency')}
          caption={t('quoteDefaults.currencyCaption')}
          required
        >
          <Form.Item
            name="currency"
            className="mb-0"
            rules={[{ required: true, message: t('validation.currencyInvalid') }]}
          >
            <Select options={CURRENCY_OPTIONS} className="w-full" />
          </Form.Item>
        </FieldRow>

        <Feature name="configurableOptions">
          <FieldRow
            title={t('quoteDefaults.optionsSelectionDeadlineDays')}
            caption={t('quoteDefaults.optionsSelectionDeadlineDaysCaption')}
            required
          >
            <Form.Item
              name="optionsSelectionDeadlineDays"
              className="mb-0"
              rules={[
                { required: true, message: t('validation.optionsSelectionDeadlineDaysInvalid') },
              ]}
            >
              <InputNumber min={0} className="w-full" suffix={t('quoteDefaults.days')} />
            </Form.Item>
          </FieldRow>
        </Feature>
        {canEdit && (
          <Button
            type="primary"
            htmlType="submit"
            loading={isPending}
            disabled={unchanged}
            className="mt-6"
          >
            {t('save')}
          </Button>
        )}
      </Form>
    </WrapperCard>
  );
}
