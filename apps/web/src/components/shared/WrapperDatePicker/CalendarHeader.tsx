'use client';
import { Button, Select } from 'antd';
import type { Dayjs } from 'dayjs';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { useLocaleStore } from '@/lib/stores/locale.store';
import { monthOptions, yearOptions } from './helpers';
import type { YearRange } from './types';

interface CalendarHeaderProps {
  value: Dayjs;
  onChange: (value: Dayjs) => void;
  years?: YearRange;
}

/** Month stepper replacing AntD Calendar's header; with `years`, the title becomes two selects. */
export function CalendarHeader({ value, onChange, years }: CalendarHeaderProps) {
  const { t } = useTranslation('common');
  const { monthYear } = useDateFormatter();
  const locale = useLocaleStore((s) => s.locale);

  return (
    <div className="flex items-center justify-between px-2 pb-2">
      <Button
        type="text"
        shape="circle"
        icon={<ChevronLeft size={18} />}
        aria-label={t('pickers.prevMonth')}
        onClick={() => onChange(value.subtract(1, 'month'))}
      />
      {years ? (
        <div className="flex gap-2">
          <Select
            className="w-24"
            aria-label={t('pickers.month')}
            value={value.month()}
            options={monthOptions(locale)}
            onChange={(month) => onChange(value.month(month))}
          />
          <Select
            className="w-24"
            aria-label={t('pickers.year')}
            value={value.year()}
            options={yearOptions(years)}
            onChange={(year) => onChange(value.year(year))}
          />
        </div>
      ) : (
        <span className="text-base font-medium text-navy">{monthYear(value.toDate())}</span>
      )}
      <Button
        type="text"
        shape="circle"
        icon={<ChevronRight size={18} />}
        aria-label={t('pickers.nextMonth')}
        onClick={() => onChange(value.add(1, 'month'))}
      />
    </div>
  );
}
