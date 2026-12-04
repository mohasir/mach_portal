'use client';
import { Button, Form, Input, Segmented, Typography, type FormInstance } from 'antd';
import { useTranslation } from 'react-i18next';
import { CLIENT_NAME_MAX, CLIENT_TYPES, PHONE_TYPES } from '@repo/schemas';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';
import { PhoneInput } from '@/components/shared/Inputs/PhoneInput';
import { useFeature } from '@/lib/auth/useFeature';
import type { ClientFormValues } from '../types';
import { ClientPersonalFields } from './ClientPersonalFields';
import { OptionalRadioGroup } from './OptionalRadioGroup';
import { ClientTaxFields } from './ClientTaxFields';

interface ClientFormProps {
  form: FormInstance<ClientFormValues>;
  initialValues: ClientFormValues;
  onSubmit: (values: ClientFormValues) => Promise<void> | void;
  isPending: boolean;
  /** The type of a client is chosen once, when it is created. */
  isEdit?: boolean;
}

export function ClientForm({ form, initialValues, onSubmit, isPending, isEdit }: ClientFormProps) {
  const { t } = useTranslation('clients');
  const taxData = useFeature('clientTaxData');
  // Preserved: without the add-on the type has no field, but a legal client still shapes the form.
  const watchedType = Form.useWatch('clientType', { form, preserve: true });
  const clientType = watchedType ?? initialValues.clientType ?? 'natural';
  const isLegal = clientType === 'legal';

  return (
    <Form
      form={form}
      layout="vertical"
      initialValues={initialValues}
      onFinish={onSubmit}
      requiredMark={false}
    >
      {taxData &&
        (isEdit ? (
          <Form.Item label={<FieldLabel title={t('form.clientType')} />}>
            <Typography.Text className="text-base">
              {t(`clientTypes.${clientType}`)}
            </Typography.Text>
          </Form.Item>
        ) : (
          <Form.Item name="clientType" label={<FieldLabel title={t('form.clientType')} />}>
            <Segmented
              block
              options={CLIENT_TYPES.map((type) => ({
                value: type,
                label: t(`clientTypes.${type}`),
              }))}
              onChange={() => form.setFieldValue('documentType', undefined)}
            />
          </Form.Item>
        ))}

      <div className={isLegal ? undefined : 'grid grid-cols-1 gap-x-4 sm:grid-cols-2'}>
        <Form.Item
          name="name"
          label={<FieldLabel title={t(isLegal ? 'form.businessName' : 'form.name')} required />}
          rules={[
            { required: true, message: t('validation.nameRequired') },
            { max: CLIENT_NAME_MAX },
          ]}
        >
          <Input
            placeholder={t(isLegal ? 'form.businessNamePlaceholder' : 'form.namePlaceholder')}
          />
        </Form.Item>
        {!isLegal && (
          <Form.Item
            name="lastName"
            label={<FieldLabel title={t('form.lastName')} />}
            rules={[{ max: CLIENT_NAME_MAX }]}
          >
            <Input placeholder={t('form.lastNamePlaceholder')} />
          </Form.Item>
        )}
      </div>

      {taxData && <ClientTaxFields clientType={clientType} />}

      <Form.Item
        name="email"
        label={<FieldLabel title={t('form.email')} />}
        rules={[{ type: 'email', message: t('validation.emailInvalid') }]}
      >
        <Input placeholder={t('form.emailPlaceholder')} />
      </Form.Item>

      <Form.Item name="phoneType" label={<FieldLabel title={t('form.phoneType')} />}>
        <OptionalRadioGroup
          options={PHONE_TYPES.map((type) => ({ value: type, label: t(`phoneTypes.${type}`) }))}
        />
      </Form.Item>
      <Form.Item name="phone" label={<FieldLabel title={t('form.phone')} />} rules={[{ max: 40 }]}>
        <PhoneInput placeholder={t('form.phonePlaceholder')} />
      </Form.Item>

      {!isLegal && <ClientPersonalFields />}

      <Form.Item
        name="address"
        label={<FieldLabel title={t('form.address')} />}
        rules={[{ max: 240 }]}
      >
        <Input.TextArea
          placeholder={t('form.addressPlaceholder')}
          autoSize={{ minRows: 3, maxRows: 5 }}
        />
      </Form.Item>

      <Form.Item
        name="notes"
        label={<FieldLabel title={t('form.notes')} />}
        rules={[{ max: 2000 }]}
      >
        <Input.TextArea
          placeholder={t('form.notesPlaceholder')}
          autoSize={{ minRows: 2, maxRows: 5 }}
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
