'use client';
import { useState } from 'react';
import { Button, DatePicker, Segmented } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { CalendarDays } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { BillingPeriod } from '@repo/schemas';
import { WrapperDialog } from '@/components/shared/WrapperDialog';
import { usePeriodLabel } from '../../hooks/usePeriodLabel';
import { pickedPeriodStart } from '../../periodHelpers';

interface LinePeriodProps {
  periodType: BillingPeriod;
  /** First day of the period, `YYYY-MM-DD`. */
  periodStart: string;
  readOnly?: boolean;
  onChange: (periodStart: string) => void;
}

const PICKER = { week: 'week', month: 'month', quarter: 'quarter', year: 'year' } as const;

export function LinePeriod({ periodType, periodStart, readOnly, onChange }: LinePeriodProps) {
  const { t } = useTranslation('quotes');
  const label = usePeriodLabel();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Dayjs>(() => dayjs(periodStart));
  const [half, setHalf] = useState<1 | 2>(1);

  const text = label(periodType, periodStart);
  if (readOnly) return <span className="text-muted text-sm">{text}</span>;

  const openDialog = () => {
    setDraft(dayjs(periodStart));
    setHalf(dayjs(periodStart).date() <= 15 ? 1 : 2);
    setOpen(true);
  };

  const apply = () => {
    onChange(pickedPeriodStart(periodType, draft.format('YYYY-MM-DD'), half));
    setOpen(false);
  };

  return (
    <>
      <Button
        type="text"
        size="small"
        className="-ml-2 self-start"
        icon={<CalendarDays size={14} />}
        onClick={openDialog}
        aria-label={t('builder.lines.period')}
      >
        {text}
      </Button>
      <WrapperDialog open={open} onClose={() => setOpen(false)} title={t('builder.lines.period')}>
        <div className="flex flex-col gap-4 p-4 pb-8">
          <DatePicker
            className="w-full"
            allowClear={false}
            picker={periodType === 'biweekly' ? 'month' : PICKER[periodType]}
            value={draft}
            onChange={(value) => value && setDraft(value)}
            getPopupContainer={(node) => node.parentElement ?? document.body}
          />
          {periodType === 'biweekly' && (
            <Segmented
              block
              value={half}
              onChange={(value) => setHalf(value as 1 | 2)}
              options={[
                { value: 1, label: t('builder.lines.firstHalf') },
                { value: 2, label: t('builder.lines.secondHalf') },
              ]}
            />
          )}
          <Button type="primary" block onClick={apply}>
            {t('builder.lines.editDone')}
          </Button>
        </div>
      </WrapperDialog>
    </>
  );
}
