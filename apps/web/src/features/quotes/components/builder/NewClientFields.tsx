'use client';
import { Form, Input, Segmented } from 'antd';
import { useTranslation } from 'react-i18next';
import { CLIENT_NAME_MAX, CLIENT_TYPES } from '@repo/schemas';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';
import { PhoneInput } from '@/components/shared/Inputs/PhoneInput';
import { useFeature } from '@/lib/auth/useFeature';
import type { NewClientDraft } from '../../hooks/useQuoteBuilder';

/** Fields of a client created along with a quote; the rest is completed on its record. */
export function NewClientFields() {
  const { t } = useTranslation('quotes');
  const { t: tClients } = useTranslation('clients');
  const taxData = useFeature('clientTaxData');
  const form = Form.useFormInstance<NewClientDraft>();
  const isLegal = Form.useWatch('clientType', form) === 'legal';

  return (
    <>
      {/* The type cannot be corrected later, so it is asked here. */}
      {taxData && (
        <Form.Item name="clientType" label={<FieldLabel title={tClients('form.clientType')} />}>
          <Segmented
            block
            options={CLIENT_TYPES.map((type) => ({
              value: type,
              label: tClients(`clientTypes.${type}`),
            }))}
          />
        </Form.Item>
      )}
      <div className={isLegal ? undefined : 'grid grid-cols-1 gap-x-4 sm:grid-cols-2'}>
        <Form.Item
          name="name"
          label={
            <FieldLabel
              title={isLegal ? tClients('form.businessName') : t('builder.client.name')}
              required
            />
          }
          rules={[
            { required: true, message: t('validation.clientRequired') },
            { max: CLIENT_NAME_MAX },
          ]}
        >
          <Input autoFocus />
        </Form.Item>
        {!isLegal && (
          <Form.Item
            name="lastName"
            label={<FieldLabel title={tClients('form.lastName')} />}
            rules={[{ max: CLIENT_NAME_MAX }]}
          >
            <Input />
          </Form.Item>
        )}
      </div>
      <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
        <Form.Item name="phone" label={<FieldLabel title={t('builder.client.phone')} />}>
          <PhoneInput />
        </Form.Item>
        <Form.Item name="email" label={<FieldLabel title={t('builder.client.email')} />}>
          <Input />
        </Form.Item>
      </div>
    </>
  );
}
