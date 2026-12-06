'use client';
import { Button, Form, Input } from 'antd';
import { useTranslation } from 'react-i18next';
import { INVOICE_VOID_REASON_MAX } from '@repo/schemas';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';
import { WrapperDialog } from '@/components/shared/WrapperDialog';
import { useVoidInvoice } from '../hooks/useInvoiceMutations';

interface VoidInvoiceDialogProps {
  invoiceId: string;
  number: string;
  open: boolean;
  onClose: () => void;
}

interface VoidFormValues {
  reason: string;
}

export function VoidInvoiceDialog({ invoiceId, number, open, onClose }: VoidInvoiceDialogProps) {
  const { t } = useTranslation('invoices');
  const [form] = Form.useForm<VoidFormValues>();
  const { voidInvoice, isPending } = useVoidInvoice();

  const onFinish = async ({ reason }: VoidFormValues) => {
    try {
      await voidInvoice(invoiceId, reason.trim());
    } catch {
      // The hook reports the error and the dialog stays open for another try.
      return;
    }
    form.resetFields();
    onClose();
  };

  return (
    <WrapperDialog
      open={open}
      onClose={onClose}
      title={t('void.title')}
      footerClassName="shadow-[0_-4px_8px_-2px_rgba(0,0,0,0.08)]"
      footer={
        <div className="py-2 pt-4">
          <Button type="primary" danger block loading={isPending} onClick={() => form.submit()}>
            {t('void.submit')}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3 p-4">
        <p className="m-0 text-gray-600">{t('void.description', { number })}</p>
        <Form<VoidFormValues>
          form={form}
          layout="vertical"
          onFinish={onFinish}
          requiredMark={false}
        >
          <Form.Item
            name="reason"
            label={<FieldLabel title={t('void.reason')} required />}
            rules={[
              { required: true, whitespace: true, message: t('validation.reasonRequired') },
              { max: INVOICE_VOID_REASON_MAX, message: t('validation.reasonTooLong') },
            ]}
            className="mb-0"
          >
            <Input.TextArea
              autoSize={{ minRows: 3, maxRows: 6 }}
              placeholder={t('void.reasonPlaceholder')}
            />
          </Form.Item>
        </Form>
      </div>
    </WrapperDialog>
  );
}
