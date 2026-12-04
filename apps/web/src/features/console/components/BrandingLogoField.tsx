'use client';
import { useState } from 'react';
import { App, Button, Image, Typography, Upload } from 'antd';
import type { UploadProps } from 'antd';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BRAND_LOGO_ALLOWED_MIME_TYPES, BRAND_LOGO_MAX_SIZE_BYTES } from '@repo/schemas';
import { useActionConfirm } from '@/components/shared/ConfirmDialogs';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { useBrandingLogo } from '../hooks/useBrandingLogo';

const ACCEPT: readonly string[] = BRAND_LOGO_ALLOWED_MIME_TYPES;
const MAX_SIZE_MB = Math.round(BRAND_LOGO_MAX_SIZE_BYTES / (1024 * 1024));

export function BrandingLogoField({
  organizationId,
  logoUrl,
}: {
  organizationId: string;
  logoUrl: string | null;
}) {
  const { t } = useTranslation('console');
  const { message } = App.useApp();
  const [confirm, confirmContextHolder] = useActionConfirm();
  const { uploadUrl, onUploaded, onUploadError, removeLogo, isRemoving } =
    useBrandingLogo(organizationId);
  const [uploading, setUploading] = useState(false);

  const onChange: UploadProps['onChange'] = ({ file }) => {
    setUploading(file.status === 'uploading');
    if (file.status === 'done') onUploaded();
    else if (file.status === 'error') {
      onUploadError((file.response as { errorCode?: string } | undefined)?.errorCode);
    }
  };

  const beforeUpload: UploadProps['beforeUpload'] = (file) => {
    if (!ACCEPT.includes(file.type)) {
      message.error(t('branding.logo.invalidType'));
      return Upload.LIST_IGNORE;
    }
    if (file.size > BRAND_LOGO_MAX_SIZE_BYTES) {
      message.error(t('branding.logo.tooLarge', { size: MAX_SIZE_MB }));
      return Upload.LIST_IGNORE;
    }
    return true;
  };

  const handleRemove = () =>
    confirm({
      title: t('branding.logo.removeConfirm.title'),
      content: t('branding.logo.removeConfirm.content'),
      danger: true,
      onOk: () => removeLogo().catch(() => {}),
    });

  return (
    <WrapperCard title={t('branding.logo.title')}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="border-line flex h-24 w-full items-center justify-center overflow-hidden rounded-xl border border-dashed p-2 sm:w-48">
          {logoUrl ? (
            <Image
              src={logoUrl}
              alt={t('branding.logo.title')}
              rootClassName="flex size-full items-center justify-center"
              className="max-h-20 object-contain"
            />
          ) : (
            <Typography.Text type="secondary" className="text-sm">
              {t('branding.logo.empty')}
            </Typography.Text>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <Upload
              name="file"
              action={uploadUrl}
              withCredentials
              accept={ACCEPT.join(',')}
              showUploadList={false}
              beforeUpload={beforeUpload}
              onChange={onChange}
              disabled={uploading}
            >
              <Button icon={<ImagePlus size={16} />} loading={uploading}>
                {logoUrl ? t('branding.logo.replace') : t('branding.logo.upload')}
              </Button>
            </Upload>
            {logoUrl && (
              <Button
                danger
                icon={<Trash2 size={16} />}
                loading={isRemoving}
                onClick={handleRemove}
              >
                {t('branding.logo.remove')}
              </Button>
            )}
          </div>
          <Typography.Text type="secondary" className="text-xs">
            {t('branding.logo.hint', { size: MAX_SIZE_MB })}
          </Typography.Text>
        </div>
      </div>
      {confirmContextHolder}
    </WrapperCard>
  );
}
