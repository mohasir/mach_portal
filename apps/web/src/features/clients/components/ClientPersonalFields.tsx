'use client';
import { Form } from 'antd';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { CLIENT_GENDERS } from '@repo/schemas';
import { FieldLabel } from '@/components/shared/Inputs/FieldLabel';
import { WrapperDatePicker } from '@/components/shared/WrapperDatePicker';
import { OptionalRadioGroup } from './OptionalRadioGroup';

/** Data only a natural person has. */
export function ClientPersonalFields() {
  const { t } = useTranslation('clients');
  const thisYear = dayjs().year();

  return (
    <>
      <Form.Item name="birthDate" label={<FieldLabel title={t('form.birthDate')} />}>
        <WrapperDatePicker
          allowClear
          className="w-full"
          sheetTitle={t('form.birthDate')}
          disabledDate={(day) => day.isAfter(dayjs(), 'day')}
          selectableYears={{ from: thisYear - 120, to: thisYear }}
        />
      </Form.Item>
      <Form.Item name="gender" label={<FieldLabel title={t('form.gender')} />}>
        <OptionalRadioGroup
          options={CLIENT_GENDERS.map((gender) => ({
            value: gender,
            label: t(`genders.${gender}`),
          }))}
        />
      </Form.Item>
    </>
  );
}
