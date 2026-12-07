'use client';
import { useTranslation } from 'react-i18next';
import { BRAND_LOGO_ALLOWED_MIME_TYPES, BRAND_LOGO_MAX_SIZE_BYTES } from '@repo/schemas';
import { ImageUploadField } from '@/components/shared/ImageUploadField';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { useBrandingLogo } from '../hooks/useBrandingLogo';

const MAX_SIZE_MB = Math.round(BRAND_LOGO_MAX_SIZE_BYTES / (1024 * 1024));

export function BrandingLogoField({
  organizationId,
  logoUrl,
}: {
  organizationId: string;
  logoUrl: string | null;
}) {
  const { t } = useTranslation('console');
  const { uploadUrl, onUploaded, onUploadError, removeLogo, isRemoving } =
    useBrandingLogo(organizationId);

  return (
    <WrapperCard title={t('branding.logo.title')}>
      <ImageUploadField
        imageUrl={logoUrl}
        uploadUrl={uploadUrl}
        accept={BRAND_LOGO_ALLOWED_MIME_TYPES}
        maxSizeBytes={BRAND_LOGO_MAX_SIZE_BYTES}
        isRemoving={isRemoving}
        onUploaded={onUploaded}
        onUploadError={onUploadError}
        onRemove={removeLogo}
        labels={{
          alt: t('branding.logo.title'),
          empty: t('branding.logo.empty'),
          upload: t('branding.logo.upload'),
          replace: t('branding.logo.replace'),
          remove: t('branding.logo.remove'),
          hint: t('branding.logo.hint', { size: MAX_SIZE_MB }),
          invalidType: t('branding.logo.invalidType'),
          tooLarge: t('branding.logo.tooLarge', { size: MAX_SIZE_MB }),
          removeConfirmTitle: t('branding.logo.removeConfirm.title'),
          removeConfirmContent: t('branding.logo.removeConfirm.content'),
        }}
      />
    </WrapperCard>
  );
}
