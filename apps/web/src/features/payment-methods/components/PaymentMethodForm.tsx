'use client';
import { Button, Form, Input, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import {
  PAYMENT_METHOD_FIELDS,
  PAYMENT_METHOD_FIELD_MAX,
  PAYMENT_METHOD_NAME_MAX,
  PAYMENT_METHOD_NOTES_MAX,
  type CreatePaymentMethodInput,
} from '@repo/schemas';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';
import { getApiErrorCode } from '@/lib/error/apiErrorCode';
import { toPaymentMethodFormValues, toPaymentMethodInput } from '../helpers';
import { PAYMENT_METHOD_NAME_TAKEN } from '../hooks/usePaymentMethods';
import type { PaymentMethodFormValues, PaymentMethodItem } from '../types';
import { PaymentMethodTypePicker } from './PaymentMethodTypePicker';

interface PaymentMethodFormProps {
  method?: PaymentMethodItem;
  onSubmit: (values: CreatePaymentMethodInput) => Promise<void>;
  isPending: boolean;
}

export function PaymentMethodForm({ method, onSubmit, isPending }: PaymentMethodFormProps) {
  const { t } = useTranslation('paymentMethods');
  const { t: ta } = useTranslation('api');
  const [form] = Form.useForm<PaymentMethodFormValues>();
  const type = Form.useWatch('type', form) ?? method?.type ?? 'bank';

  const onFinish = async (values: PaymentMethodFormValues) => {
    try {
      // The type has no field when editing, so it is not among the submitted values.
      await onSubmit(toPaymentMethodInput({ ...values, type }));
    } catch (error) {
      // Any other failure was already reported by the mutation.
      if (getApiErrorCode(error) === PAYMENT_METHOD_NAME_TAKEN)
        form.setFields([{ name: 'name', errors: [ta(`errors.${PAYMENT_METHOD_NAME_TAKEN}`)] }]);
    }
  };

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={toPaymentMethodFormValues(method)}
      onFinish={onFinish}
      requiredMark={false}
    >
      {method ? (
        <Form.Item label={<FieldLabel title={t('form.type')} />}>
          <Typography.Text className="text-base">{t(`types.${method.type}`)}</Typography.Text>
        </Form.Item>
      ) : (
        <Form.Item name="type" label={<FieldLabel title={t('form.type')} required />}>
          <PaymentMethodTypePicker />
        </Form.Item>
      )}

      <Form.Item
        name="name"
        label={<FieldLabel title={t('form.name')} required />}
        rules={[{ required: true, whitespace: true, message: t('validation.nameRequired') }]}
      >
        <Input maxLength={PAYMENT_METHOD_NAME_MAX} placeholder={t('form.namePlaceholder')} />
      </Form.Item>

      {PAYMENT_METHOD_FIELDS[type].map(({ key, required }) => (
        <Form.Item
          key={`${type}.${key}`}
          name={['details', key]}
          label={<FieldLabel title={t(`fields.${key}`)} required={required} />}
          rules={
            required
              ? [{ required: true, whitespace: true, message: t('validation.fieldRequired') }]
              : undefined
          }
        >
          <Input maxLength={PAYMENT_METHOD_FIELD_MAX} />
        </Form.Item>
      ))}

      <Form.Item name="notes" label={<FieldLabel title={t('form.notes')} />}>
        <Input.TextArea
          autoSize={{ minRows: 2, maxRows: 5 }}
          maxLength={PAYMENT_METHOD_NOTES_MAX}
          placeholder={t('form.notesPlaceholder')}
        />
      </Form.Item>

      <Form.Item className="mb-0">
        <Button type="primary" htmlType="submit" loading={isPending} block>
          {t('form.save')}
        </Button>
      </Form.Item>
    </Form>
  );
}
