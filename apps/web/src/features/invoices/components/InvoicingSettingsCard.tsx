'use client';
import { Button, Form, Input, Radio, Skeleton } from 'antd';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import {
  INVOICE_NOTES_MAX,
  INVOICE_PREFIX_MAX,
  INVOICE_SETTLEMENTS,
  INVOICE_SIGNATURE_TEXT_MAX,
  type InvoiceSettlement,
} from '@repo/schemas';
import { FieldRow } from '@/components/shared/Inputs/FieldRow';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { useCan } from '@/lib/auth/useCan';
import { useIsFormUnchanged } from '@/lib/hooks/useIsFormUnchanged';
import { useInvoiceSettings, useUpdateInvoiceSettings } from '../hooks/useInvoiceSettings';
import { InvoiceSignatureField } from './InvoiceSignatureField';

interface InvoicingSettingsValues {
  prefix: string;
  settlement: InvoiceSettlement;
  notes: string;
  signatureName: string;
  signatureTitle: string;
}

export function InvoicingSettingsCard() {
  const { t } = useTranslation('invoices');
  const { t: tSettings } = useTranslation('settings');
  const can = useCan();
  const canView = can({ [RESOURCES.INVOICE_SETTINGS]: [ACTIONS.VIEW] });
  const { data, isLoading } = useInvoiceSettings(canView);
  const { updateSettings, isPending } = useUpdateInvoiceSettings();
  const [form] = Form.useForm<InvoicingSettingsValues>();
  const initialValues = data
    ? {
        prefix: data.prefix,
        settlement: data.settlement,
        notes: data.notes,
        signatureName: data.signatureName,
        signatureTitle: data.signatureTitle,
      }
    : undefined;
  const unchanged = useIsFormUnchanged(form, initialValues);

  if (!canView) return null;
  if (isLoading || !data) return <Skeleton active paragraph={{ rows: 4 }} />;

  const canEdit = can({ [RESOURCES.INVOICE_SETTINGS]: [ACTIONS.UPDATE] });

  return (
    <WrapperCard title={t('settings.title')}>
      <Form
        key={JSON.stringify(initialValues)}
        form={form}
        layout="vertical"
        initialValues={initialValues}
        onFinish={(values) => void updateSettings(values)}
        disabled={!canEdit}
      >
        <FieldRow title={t('settings.prefix')} caption={t('settings.prefixCaption')} required>
          <Form.Item
            name="prefix"
            className="mb-0"
            rules={[
              {
                required: true,
                pattern: new RegExp(`^[A-Za-z0-9]{1,${INVOICE_PREFIX_MAX}}$`),
                message: t('validation.prefixInvalid'),
              },
            ]}
          >
            <Input maxLength={INVOICE_PREFIX_MAX} />
          </Form.Item>
        </FieldRow>

        <FieldRow
          title={t('settings.settlementTitle')}
          caption={t('settings.settlementCaption')}
          required
        >
          <Form.Item name="settlement" className="mb-0">
            <Radio.Group className="flex flex-col gap-1">
              {INVOICE_SETTLEMENTS.map((mode) => (
                <Radio key={mode} value={mode}>
                  {t(`settings.settlement.${mode}`)}
                </Radio>
              ))}
            </Radio.Group>
          </Form.Item>
        </FieldRow>

        <FieldRow title={t('settings.notes')} caption={t('settings.notesCaption')}>
          <Form.Item name="notes" className="mb-0">
            <Input.TextArea
              rows={3}
              maxLength={INVOICE_NOTES_MAX}
              showCount
              placeholder={t('settings.notesPlaceholder')}
            />
          </Form.Item>
        </FieldRow>

        <FieldRow title={t('settings.signature.title')} caption={t('settings.signature.caption')}>
          <div className="flex flex-col gap-3">
            <InvoiceSignatureField signatureUrl={data.signatureUrl} disabled={!canEdit} />
            <Form.Item name="signatureName" label={t('settings.signature.name')} className="mb-0">
              <Input
                maxLength={INVOICE_SIGNATURE_TEXT_MAX}
                placeholder={t('settings.signature.optional')}
              />
            </Form.Item>
            <Form.Item name="signatureTitle" label={t('settings.signature.role')} className="mb-0">
              <Input
                maxLength={INVOICE_SIGNATURE_TEXT_MAX}
                placeholder={t('settings.signature.optional')}
              />
            </Form.Item>
          </div>
        </FieldRow>

        {canEdit && (
          <Button
            type="primary"
            htmlType="submit"
            loading={isPending}
            disabled={unchanged}
            className="mt-6"
          >
            {tSettings('save')}
          </Button>
        )}
      </Form>
    </WrapperCard>
  );
}
