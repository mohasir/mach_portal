'use client';
import { App, Button, Form, Select, Skeleton } from 'antd';
import { useTranslation } from 'react-i18next';
import { LOCALES, TIME_FORMATS, type AppLocale, type TimeFormat } from '@repo/schemas';
import { FieldRow } from '@/components/shared/Inputs/FieldRow';
import { WrapperAlert } from '@/components/shared/WrapperAlert';
import { WrapperCard } from '@/components/shared/WrapperCard';
import { WrapperSpin } from '@/components/shared/WrapperSpin';
import { useIsFormUnchanged } from '@/lib/hooks/useIsFormUnchanged';
import { useLocaleStore } from '@/lib/stores/locale.store';
import { useChangePreferences } from '../../hooks/useChangePreferences';
import { useUserPreferences } from '../../hooks/useUserPreferences';

interface UserPreferencesFormValues {
  locale: AppLocale;
  timeFormat: TimeFormat;
}

export function UserPreferencesCard() {
  const { t } = useTranslation('settings');
  const { message } = App.useApp();
  const { data, isLoading, isError, refetch } = useUserPreferences();
  const { change, switchingLocale, isPending } = useChangePreferences();
  const currentLocale = useLocaleStore((s) => s.locale);
  const [form] = Form.useForm<UserPreferencesFormValues>();

  const initialValues: UserPreferencesFormValues | undefined = data
    ? {
        locale: data.locale ?? currentLocale,
        timeFormat: data.timeFormat,
      }
    : undefined;
  const unchanged = useIsFormUnchanged(form, initialValues);

  if (isError)
    return (
      <WrapperAlert
        type="error"
        closeable={false}
        title={t('userPreferences.loadError')}
        actionText={t('userPreferences.retry')}
        onAction={() => void refetch()}
      />
    );
  if (isLoading || !initialValues) return <Skeleton active paragraph={{ rows: 3 }} />;

  const onFinish = async (values: UserPreferencesFormValues) => {
    if (await change(values)) message.success(t('saveSuccess'));
  };

  return (
    <WrapperCard title={t('userPreferences.cardTitle')}>
      <WrapperSpin spinning={switchingLocale} />
      <Form
        key={JSON.stringify(initialValues)}
        form={form}
        layout="vertical"
        initialValues={initialValues}
        onFinish={onFinish}
      >
        <FieldRow
          title={t('userPreferences.language')}
          caption={t('userPreferences.languageCaption')}
        >
          <Form.Item name="locale" className="mb-0">
            <Select
              className="w-full"
              options={LOCALES.map((value) => ({
                value,
                label: t(`userPreferences.languages.${value}`),
              }))}
            />
          </Form.Item>
        </FieldRow>

        <FieldRow
          title={t('userPreferences.timeFormat')}
          caption={t('userPreferences.timeFormatCaption')}
        >
          <Form.Item name="timeFormat" className="mb-0">
            <Select
              className="w-full"
              options={TIME_FORMATS.map((value) => ({
                value,
                label: t(`userPreferences.timeFormats.${value}`),
              }))}
            />
          </Form.Item>
        </FieldRow>

        <Button
          type="primary"
          htmlType="submit"
          loading={isPending}
          disabled={unchanged}
          className="mt-6"
        >
          {t('save')}
        </Button>
      </Form>
    </WrapperCard>
  );
}
