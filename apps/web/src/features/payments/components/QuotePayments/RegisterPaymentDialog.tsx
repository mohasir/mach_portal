'use client';
import { Button, DatePicker, Form, Input, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useTranslation } from 'react-i18next';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';
import { MoneyInput } from '@/components/shared/Inputs/MoneyInput';
import { WrapperDialog } from '@/components/shared/WrapperDialog';
import { PAYMENT_METHOD_ICONS, usePaymentMethodOptions } from '@/features/payment-methods';
import { getApiErrorCode } from '@/lib/error/apiErrorCode';
import { useRegisterPayment } from '../../hooks/usePaymentMutations';
import { NoPaymentMethodsAlert } from './NoPaymentMethodsAlert';

interface RegisterPaymentDialogProps {
  quoteId: string;
  total: number;
  balance: number;
  open: boolean;
  onClose: () => void;
}

interface PaymentFormValues {
  paymentMethodId?: string;
  percent?: number;
  amount?: number;
  paidAt: Dayjs;
  reference?: string;
  notes?: string;
}

const PERCENT_OPTIONS = [20, 30, 40, 50];

export function RegisterPaymentDialog({
  quoteId,
  total,
  balance,
  open,
  onClose,
}: RegisterPaymentDialogProps) {
  const { t } = useTranslation('payments');
  const [form] = Form.useForm<PaymentFormValues>();
  const { registerPayment, isPending } = useRegisterPayment();
  const { data: methods, isLoading: loadingMethods } = usePaymentMethodOptions({ enabled: open });
  const noMethods = methods?.length === 0;

  const onFinish = async (values: PaymentFormValues) => {
    try {
      await registerPayment(quoteId, {
        paymentMethodId: values.paymentMethodId!,
        amount: values.amount ?? 0,
        paidAt: values.paidAt.format('YYYY-MM-DD'),
        reference: values.reference,
        notes: values.notes,
      });
    } catch (error) {
      // The hook reports the error; a method that stopped being usable must be picked again.
      if (getApiErrorCode(error)?.startsWith('PAYMENT_METHOD_')) {
        form.setFieldValue('paymentMethodId', undefined);
      }
      return;
    }
    form.resetFields();
    onClose();
  };

  const onPercentChange = (percent: number) => {
    const amountCents = Math.min(balance, Math.round((total * percent) / 100));
    form.setFieldValue('amount', amountCents);
  };

  return (
    <WrapperDialog
      open={open}
      onClose={onClose}
      title={t('quote.register.title')}
      footerClassName="shadow-[0_-4px_8px_-2px_rgba(0,0,0,0.08)]"
      footer={
        <div className="py-2 pt-4">
          <Button
            type="primary"
            block
            loading={isPending}
            disabled={!methods?.length}
            onClick={() => form.submit()}
          >
            {t('quote.register.submit')}
          </Button>
        </div>
      }
    >
      <div className="p-4">
        <Form<PaymentFormValues>
          form={form}
          layout="vertical"
          onFinish={onFinish}
          initialValues={{ paidAt: dayjs() }}
          requiredMark={false}
        >
          <div className="flex flex-col gap-3">
            {noMethods && <NoPaymentMethodsAlert />}
            <Form.Item
              name="paymentMethodId"
              label={<FieldLabel title={t('quote.register.method')} required />}
              rules={[{ required: true }]}
              className="mb-0"
            >
              <Select
                placeholder={t('quote.register.methodPlaceholder')}
                loading={loadingMethods}
                disabled={noMethods}
                options={methods?.map((method) => {
                  const MethodIcon = PAYMENT_METHOD_ICONS[method.type];
                  return {
                    value: method.id,
                    label: (
                      <span className="flex items-center gap-2">
                        <MethodIcon size={14} className="shrink-0" />
                        {method.name}
                      </span>
                    ),
                  };
                })}
              />
            </Form.Item>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Form.Item
                name="percent"
                label={<FieldLabel title={t('quote.register.percent')} />}
                className="mb-0"
              >
                <Select
                  allowClear
                  placeholder={t('quote.register.percentPlaceholder')}
                  options={PERCENT_OPTIONS.map((percent) => ({
                    value: percent,
                    label: `${percent}%`,
                  }))}
                  onChange={onPercentChange}
                />
              </Form.Item>
              <Form.Item
                name="amount"
                label={<FieldLabel title={t('quote.register.amount')} required />}
                rules={[{ required: true }]}
                className="mb-0"
              >
                <MoneyInput className="w-full" min={1} max={balance > 0 ? balance : undefined} />
              </Form.Item>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Form.Item
                name="paidAt"
                label={<FieldLabel title={t('quote.register.date')} required />}
                rules={[{ required: true }]}
                className="mb-0"
              >
                <DatePicker
                  className="w-full"
                  disabledDate={(day) => day.isAfter(dayjs(), 'day')}
                />
              </Form.Item>
              <Form.Item
                name="reference"
                label={<FieldLabel title={t('quote.register.reference')} />}
                className="mb-0"
              >
                <Input placeholder={t('quote.register.referencePlaceholder')} />
              </Form.Item>
            </div>
            <Form.Item
              name="notes"
              label={<FieldLabel title={t('quote.register.notes')} />}
              className="mb-0"
            >
              <Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} />
            </Form.Item>
          </div>
        </Form>
      </div>
    </WrapperDialog>
  );
}
