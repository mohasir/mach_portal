'use client';
import { useState } from 'react';
import { App, Button, Empty, Image } from 'antd';
import { FileText, Paperclip, Trash2, User, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { AttachmentUploadModal } from '@/components/shared/Attachment';
import { useDeleteConfirm } from '@/components/shared/ConfirmDialogs';
import { IconButton } from '@/components/shared/IconButton';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { PAYMENT_METHOD_ICONS } from '@/features/payment-methods';
import { useCan } from '@/lib/auth/useCan';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { useMoneyFormatter } from '@/lib/hooks/useMoneyFormatter';
import {
  useRemovePayment,
  useRemovePaymentAttachment,
  useUploadPaymentAttachment,
} from '../../hooks/usePaymentMutations';
import type { QuotePayments } from '../../types';

interface PaymentHistoryCardProps {
  quoteId: string;
  payments: QuotePayments['payments'];
}

export function PaymentHistoryCard({ quoteId, payments }: PaymentHistoryCardProps) {
  const { t } = useTranslation('payments');
  const { date } = useDateFormatter();
  const { money } = useMoneyFormatter();
  const { modal } = App.useApp();
  const isDesktop = useIsDesktop();
  const can = useCan();
  const canUploadAttachment = can({ [RESOURCES.PAYMENT]: [ACTIONS.UPLOAD_ATTACHMENT] });
  // Same permission gates both deleting a payment and deleting one of its attachments.
  const canDeletePayment = can({ [RESOURCES.PAYMENT]: [ACTIONS.DELETE] });
  const [confirmDelete, deleteContextHolder] = useDeleteConfirm();
  const { uploadUrl, onUploaded, onUploadError } = useUploadPaymentAttachment();
  const { removeAttachment } = useRemovePaymentAttachment();
  const { removePayment } = useRemovePayment();
  const [uploadPaymentId, setUploadPaymentId] = useState<string | null>(null);

  const onRemoveAttachment = (attachmentId: string) => {
    const options = {
      title: t('quote.attachments.removeConfirmTitle'),
      content: t('quote.attachments.removeConfirmContent'),
      onOk: () => removeAttachment(quoteId, attachmentId),
    };
    if (!isDesktop) return confirmDelete(options);
    modal.confirm({ ...options, okButtonProps: { danger: true } });
  };

  const onRemovePayment = (paymentId: string) => {
    const options = {
      title: t('quote.removeConfirmTitle'),
      content: t('quote.removeConfirmContent'),
      onOk: () => removePayment(quoteId, paymentId),
    };
    if (!isDesktop) return confirmDelete(options);
    modal.confirm({ ...options, okButtonProps: { danger: true } });
  };

  return (
    <>
      <WrapperCard title={t('quote.history.title')}>
        {payments.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('quote.history.empty')} />
        ) : (
          <div className="flex flex-col">
            {payments.map((payment, index) => {
              const MethodIcon = PAYMENT_METHOD_ICONS[payment.methodType];
              return (
                <div
                  key={payment.id}
                  className={`flex flex-col gap-1 py-2 text-base ${index > 0 ? 'border-line border-t' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{money(payment.amount)}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500">{date(payment.paidAt)}</span>
                      {canDeletePayment && (
                        <IconButton
                          icon={Trash2}
                          size="xs"
                          danger
                          onClick={() => onRemovePayment(payment.id)}
                          aria-label={t('quote.remove')}
                          className="bg-error/20 text-error"
                        />
                      )}
                    </div>
                  </div>
                  <span className="flex items-center gap-1 text-xs text-gray-500">
                    <MethodIcon size={14} className="shrink-0" />
                    {payment.methodName}
                    {payment.reference ? ` · ${payment.reference}` : ''}
                  </span>
                  {payment.createdByName && (
                    <span className="flex items-center gap-1 text-xs text-gray-500">
                      <User size={14} className="shrink-0" />
                      {t('quote.history.registeredBy', { name: payment.createdByName })}
                    </span>
                  )}
                  {payment.notes && <span className="text-xs text-gray-500">{payment.notes}</span>}
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {payment.attachments.map((attachment) => (
                      <div key={attachment.id} className="group relative">
                        {attachment.mimeType.startsWith('image/') ? (
                          <Image
                            src={attachment.url}
                            alt={attachment.fileName}
                            width={36}
                            height={36}
                            className="rounded object-cover"
                          />
                        ) : (
                          <a
                            href={attachment.url}
                            target="_blank"
                            rel="noreferrer"
                            title={attachment.fileName}
                            className="border-line text-gray-500 flex h-9 w-9 items-center justify-center rounded border"
                          >
                            <FileText size={16} />
                          </a>
                        )}
                        {canDeletePayment && (
                          <button
                            type="button"
                            onClick={() => onRemoveAttachment(attachment.id)}
                            aria-label={t('quote.attachments.remove')}
                            className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-gray-500 opacity-0 shadow transition-opacity group-hover:opacity-100 hover:text-red-600"
                          >
                            <X size={10} />
                          </button>
                        )}
                      </div>
                    ))}
                    {canUploadAttachment && (
                      <Button
                        size="small"
                        type="dashed"
                        icon={<Paperclip size={12} />}
                        onClick={() => setUploadPaymentId(payment.id)}
                      >
                        {t('quote.attachments.upload')}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </WrapperCard>

      <AttachmentUploadModal
        open={!!uploadPaymentId}
        onClose={() => setUploadPaymentId(null)}
        title={t('quote.attachments.uploadModalTitle')}
        dragText={t('quote.attachments.dragText')}
        hintText={(maxSizeMb) => t('quote.attachments.dragHint', { maxSize: maxSizeMb })}
        invalidTypeMessage={t('quote.attachments.invalidType')}
        tooLargeMessage={t('quote.attachments.tooLarge')}
        action={uploadPaymentId ? uploadUrl(uploadPaymentId) : ''}
        onUploaded={onUploaded}
        onUploadError={onUploadError}
      />
      {deleteContextHolder}
    </>
  );
}
