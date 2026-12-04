import type { ReactNode } from 'react';
import type { DatePickerProps } from 'antd';
import type { Dayjs } from 'dayjs';

export interface YearRange {
  from: number;
  to: number;
}

export interface WrapperDatePickerProps extends Omit<
  DatePickerProps,
  'value' | 'onChange' | 'open' | 'picker' | 'disabledDate'
> {
  value?: Dayjs | null;
  onChange?: (value: Dayjs | null) => void;
  /** Title of the mobile bottom sheet. */
  sheetTitle?: ReactNode;
  disabledDate?: (date: Dayjs) => boolean;
  /** For dates far from today: the mobile calendar header offers month and year selects. */
  selectableYears?: YearRange;
}
