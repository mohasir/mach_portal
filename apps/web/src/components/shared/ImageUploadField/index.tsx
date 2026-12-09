'use client';
import { useState, type ReactNode } from 'react';
import { App, Button, Image, Typography, Upload } from 'antd';
import type { UploadProps } from 'antd';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useActionConfirm } from '@/components/shared/ConfirmDialogs';

interface ImageUploadFieldProps {
  imageUrl: string | null;
  /** Multipart goes to an Express route, not tRPC; AntD's uploader posts the file itself. */
  uploadUrl: string;
  accept: readonly string[];
  maxSizeBytes: number;
  disabled?: boolean;
  isRemoving: boolean;
  onUploaded: () => void;
  onUploadError: (errorCode: string | undefined) => void;
  onRemove: () => Promise<unknown>;
  /** `avatar` stacks a centered preview, the caption, then the actions. */
  layout?: 'inline' | 'avatar';
  /** Shown under the preview in the avatar layout. */
  caption?: ReactNode;
  labels: {
    alt: string;
    empty: string;
    upload: string;
    replace: string;
    remove: string;
    hint: string;
    invalidType: string;
    tooLarge: string;
    removeConfirmTitle: string;
    removeConfirmContent: string;
  };
}

/** One image with its preview: upload, replace and remove. */
export function ImageUploadField({
  imageUrl,
  uploadUrl,
  accept,
  maxSizeBytes,
  disabled,
  isRemoving,
  onUploaded,
  onUploadError,
  onRemove,
  layout = 'inline',
  caption,
  labels,
}: ImageUploadFieldProps) {
  const { message } = App.useApp();
  const [confirm, confirmContextHolder] = useActionConfirm();
  const [uploading, setUploading] = useState(false);

  const onChange: UploadProps['onChange'] = ({ file }) => {
    setUploading(file.status === 'uploading');
    if (file.status === 'done') onUploaded();
    else if (file.status === 'error') {
      onUploadError((file.response as { errorCode?: string } | undefined)?.errorCode);
    }
  };

  const beforeUpload: UploadProps['beforeUpload'] = (file) => {
    if (!accept.includes(file.type)) {
      message.error(labels.invalidType);
      return Upload.LIST_IGNORE;
    }
    if (file.size > maxSizeBytes) {
      message.error(labels.tooLarge);
      return Upload.LIST_IGNORE;
    }
    return true;
  };

  const handleRemove = () =>
    confirm({
      title: labels.removeConfirmTitle,
      content: labels.removeConfirmContent,
      danger: true,
      onOk: () => onRemove().catch(() => {}),
    });

  const avatar = layout === 'avatar';

  return (
    <div
      className={
        avatar
          ? 'flex flex-col items-center gap-3'
          : 'flex flex-col gap-3 sm:flex-row sm:items-center'
      }
    >
      <div
        className={`border-line flex items-center justify-center overflow-hidden border p-2 ${
          avatar ? 'size-36 rounded-3xl' : 'h-24 w-full rounded-xl border-dashed sm:w-48'
        }`}
      >
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={labels.alt}
            rootClassName="flex size-full items-center justify-center"
            className={avatar ? 'max-h-28 object-contain' : 'max-h-20 object-contain'}
          />
        ) : (
          <Typography.Text type="secondary" className="text-sm">
            {labels.empty}
          </Typography.Text>
        )}
      </div>
      {avatar && caption}
      <div className={`flex flex-col gap-2 ${avatar ? 'items-center text-center' : ''}`}>
        {!disabled && (
          <div className={`flex flex-wrap gap-2 ${avatar ? 'justify-center' : ''}`}>
            <Upload
              name="file"
              action={uploadUrl}
              withCredentials
              accept={accept.join(',')}
              showUploadList={false}
              beforeUpload={beforeUpload}
              onChange={onChange}
              disabled={uploading}
            >
              <Button icon={<ImagePlus size={16} />} loading={uploading}>
                {imageUrl ? labels.replace : labels.upload}
              </Button>
            </Upload>
            {imageUrl && (
              <Button
                danger
                icon={<Trash2 size={16} />}
                loading={isRemoving}
                onClick={handleRemove}
              >
                {labels.remove}
              </Button>
            )}
          </div>
        )}
        <Typography.Text type="secondary" className="text-xs">
          {labels.hint}
        </Typography.Text>
      </div>
      {confirmContextHolder}
    </div>
  );
}
