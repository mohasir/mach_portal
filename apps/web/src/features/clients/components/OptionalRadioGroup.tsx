'use client';
import { Radio } from 'antd';

interface OptionalRadioGroupProps<T extends string> {
  options: { value: T; label: string }[];
  value?: T;
  onChange?: (value: T | undefined) => void;
}

export function OptionalRadioGroup<T extends string>({
  options,
  value,
  onChange,
}: OptionalRadioGroupProps<T>) {
  return (
    <Radio.Group value={value ?? null} onChange={(event) => onChange?.(event.target.value as T)}>
      {options.map((option) => (
        <Radio
          key={option.value}
          value={option.value}
          // A radio fires no change when clicked while checked; without this an optional field
          // could never be emptied again.
          onClick={() => value === option.value && onChange?.(undefined)}
        >
          {option.label}
        </Radio>
      ))}
    </Radio.Group>
  );
}
