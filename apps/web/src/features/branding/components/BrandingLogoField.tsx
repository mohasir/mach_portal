'use client';
import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { BRAND_LOGO_ALLOWED_MIME_TYPES, BRAND_LOGO_MAX_SIZE_BYTES } from '@repo/schemas';
import { ImageUploadField } from '@/components/shared/ImageUploadField';
import type { BrandingLogoActions } from '../types';

const MAX_SIZE_MB = Math.round(BRAND_LOGO_MAX_SIZE_BYTES / (1024 * 1024));

export function BrandingLogoField({
  logoUrl,
  logo,
  name,
  readOnly,
}: {
  logoUrl: string | null;
  logo: BrandingLogoActions;
  name: string;
  readOnly?: boolean;
}) {
  const { t } = useTranslation('branding');
  const { uploadUrl, onUploaded, onUploadError, remove, isRemoving } = logo;

  return (
    <ImageUploadField
      layout="avatar"
      caption={
        <Typography.Text strong className="text-navy text-xl">
          {name}
        </Typography.Text>
      }
      imageUrl={logoUrl}
      uploadUrl={uploadUrl}
      accept={BRAND_LOGO_ALLOWED_MIME_TYPES}
      maxSizeBytes={BRAND_LOGO_MAX_SIZE_BYTES}
      isRemoving={isRemoving}
      onUploaded={onUploaded}
      onUploadError={onUploadError}
      onRemove={remove}
      disabled={readOnly}
      labels={{
        alt: t('logo.title'),
        empty: t('logo.empty'),
        upload: t('logo.upload'),
        replace: t('logo.replace'),
        remove: t('logo.remove'),
        hint: t('logo.hint', { size: MAX_SIZE_MB }),
        invalidType: t('logo.invalidType'),
        tooLarge: t('logo.tooLarge', { size: MAX_SIZE_MB }),
        removeConfirmTitle: t('logo.removeConfirm.title'),
        removeConfirmContent: t('logo.removeConfirm.content'),
      }}
    />
  );
}
