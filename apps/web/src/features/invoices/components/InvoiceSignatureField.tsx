'use client';
import { useTranslation } from 'react-i18next';
import {
  INVOICE_SIGNATURE_ALLOWED_MIME_TYPES,
  INVOICE_SIGNATURE_MAX_SIZE_BYTES,
} from '@repo/schemas';
import { ImageUploadField } from '@/components/shared/ImageUploadField';
import { useInvoiceSignature } from '../hooks/useInvoiceSignature';

const MAX_SIZE_MB = Math.round(INVOICE_SIGNATURE_MAX_SIZE_BYTES / (1024 * 1024));

export function InvoiceSignatureField({
  signatureUrl,
  disabled,
}: {
  signatureUrl: string | null;
  disabled: boolean;
}) {
  const { t } = useTranslation('invoices');
  const { uploadUrl, onUploaded, onUploadError, removeSignature, isRemoving } =
    useInvoiceSignature();

  return (
    <ImageUploadField
      imageUrl={signatureUrl}
      uploadUrl={uploadUrl}
      accept={INVOICE_SIGNATURE_ALLOWED_MIME_TYPES}
      maxSizeBytes={INVOICE_SIGNATURE_MAX_SIZE_BYTES}
      disabled={disabled}
      isRemoving={isRemoving}
      onUploaded={onUploaded}
      onUploadError={onUploadError}
      onRemove={removeSignature}
      labels={{
        alt: t('settings.signature.title'),
        empty: t('settings.signature.empty'),
        upload: t('settings.signature.upload'),
        replace: t('settings.signature.replace'),
        remove: t('settings.signature.remove'),
        hint: t('settings.signature.hint', { size: MAX_SIZE_MB }),
        invalidType: t('settings.signature.invalidType'),
        tooLarge: t('settings.signature.tooLarge', { size: MAX_SIZE_MB }),
        removeConfirmTitle: t('settings.signature.removeConfirm.title'),
        removeConfirmContent: t('settings.signature.removeConfirm.content'),
      }}
    />
  );
}
