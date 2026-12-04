'use client';
import { Form, Input } from 'antd';
import { useTranslation } from 'react-i18next';
import {
  CLIENT_DOCUMENT_NUMBER_MAX,
  CLIENT_DOCUMENT_TYPES_BY_TYPE,
  type ClientType,
} from '@repo/schemas';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';
import { OptionalRadioGroup } from './OptionalRadioGroup';

export function ClientTaxFields({ clientType }: { clientType: ClientType }) {
  const { t } = useTranslation('clients');

  return (
    <>
      <Form.Item name="documentType" label={<FieldLabel title={t('form.documentType')} />}>
        <OptionalRadioGroup
          options={CLIENT_DOCUMENT_TYPES_BY_TYPE[clientType].map((type) => ({
            value: type,
            label: t(`documentTypes.${type}`),
          }))}
        />
      </Form.Item>
      <Form.Item
        name="documentNumber"
        label={<FieldLabel title={t('form.documentNumber')} />}
        rules={[{ max: CLIENT_DOCUMENT_NUMBER_MAX }]}
      >
        <Input />
      </Form.Item>
    </>
  );
}
