'use client';
import { Segmented, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { LOCALES, TIME_FORMATS } from '@repo/schemas';
import { WrapperSpin } from '@/components/shared/WrapperSpin';
import { useChangePreferences } from '@/features/settings';
import { useLocaleStore } from '@/lib/stores/locale.store';
import { useTimeFormatStore } from '@/lib/stores/timeFormat.store';

export function UserDrawerPreferences({ persist }: { persist?: boolean }) {
  const { t } = useTranslation('settings');
  const { change, switchingLocale } = useChangePreferences({ persist });
  const locale = useLocaleStore((s) => s.locale);
  const timeFormat = useTimeFormatStore((s) => s.timeFormat);

  return (
    <div className="flex flex-col gap-3 px-4">
      <WrapperSpin spinning={switchingLocale} />
      <div className="flex flex-col gap-1">
        <Typography.Text type="secondary">{t('userPreferences.language')}</Typography.Text>
        <Segmented
          block
          value={locale}
          onChange={(value) => void change({ locale: value })}
          options={LOCALES.map((value) => ({
            value,
            label: t(`userPreferences.languages.${value}`),
          }))}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Typography.Text type="secondary">{t('userPreferences.timeFormat')}</Typography.Text>
        <Segmented
          block
          value={timeFormat}
          onChange={(value) => void change({ timeFormat: value })}
          options={TIME_FORMATS.map((value) => ({
            value,
            label: t(`userPreferences.timeFormats.${value}`),
          }))}
        />
      </div>
    </div>
  );
}
