'use client';
import { Button, ColorPicker } from 'antd';
import { useTranslation } from 'react-i18next';

// An absent color means the PDF service default, so it needs a way back to "unset".
export function BrandingColorInput({
  value,
  fallback,
  onChange,
}: {
  value?: string;
  fallback: string;
  onChange?: (value: string | undefined) => void;
}) {
  const { t } = useTranslation('console');

  return (
    <div className="flex items-center gap-2">
      <ColorPicker
        value={value ?? fallback}
        onChangeComplete={(color) => onChange?.(color.toHexString())}
        disabledAlpha
        format="hex"
        disabledFormat
        className="h-8 w-16"
        classNames={{ body: 'w-full h-full' }}
      />
      {value ? (
        <Button type="link" size="small" onClick={() => onChange?.(undefined)}>
          {t('branding.colors.reset')}
        </Button>
      ) : (
        <span className="text-muted text-xs">{t('branding.colors.default')}</span>
      )}
    </div>
  );
}
