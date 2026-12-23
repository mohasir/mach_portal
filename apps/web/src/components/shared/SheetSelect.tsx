'use client';
import { useState } from 'react';
import type { ReactElement } from 'react';
import { Popover, Select, Typography, type SelectProps } from 'antd';
import { AvatarUser } from '@/components/shared/AvatarUser';
import { BottomSheet } from '@/components/shared/BottomSheet';
import { WrapperAssign } from '@/components/shared/WrapperAssign';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';

export interface SheetSelectOption {
  value: string;
  /** Text shown in the field and matched by the search. */
  label: string;
  /** Name shown in the mobile sheet row, when it differs from `label`. */
  name?: string;
  image?: string | null;
  /** Secondary line in the mobile sheet row. */
  description?: string;
}

interface SheetLabels {
  title: string;
  searchPlaceholder: string;
  currentLabel: string;
  otherLabel: string;
  emptyDescription: string;
  removeAriaLabel: string;
}

const Row = ({ option }: { option: SheetSelectOption }) => (
  <AvatarUser
    name={option.name ?? option.label}
    image={option.image}
    extra={
      option.description ? (
        <Typography.Text type="secondary" className="block truncate text-sm">
          {option.description}
        </Typography.Text>
      ) : undefined
    }
  />
);

interface AssignSheetProps {
  open: boolean;
  onClose: () => void;
  options: SheetSelectOption[];
  value?: string | null;
  /** Receives the picked value, or undefined when the current one is removed. */
  onSelect: (value: string | undefined) => void;
  isLoading?: boolean;
  labels: SheetLabels;
}

interface AssignPickerProps {
  options: SheetSelectOption[];
  value?: string | null;
  /** Receives the picked value, or undefined when the current one is removed. */
  onSelect: (value: string | undefined) => void;
  isLoading?: boolean;
  labels: SheetLabels;
}

/** Searchable list to pick (or clear) one option; shared by the mobile sheet and the desktop popover. */
function AssignPicker({ options, value, onSelect, isLoading, labels }: AssignPickerProps) {
  const [search, setSearch] = useState('');

  const current = options.find((o) => o.value === value);
  const others = options.filter(
    (o) => o.value !== value && o.label.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <WrapperAssign
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder={labels.searchPlaceholder}
      assignedLabel={labels.currentLabel}
      assignedItems={current ? [current] : []}
      assignedItemKey={(option) => option.value}
      renderAssignedItem={(option) => <Row option={option} />}
      onRemoveAssigned={() => onSelect(undefined)}
      removeAriaLabel={labels.removeAriaLabel}
      isLoading={!!isLoading}
      items={others}
      itemKey={(option) => option.value}
      renderItem={(option) => <Row option={option} />}
      onSelectItem={(option) => onSelect(option.value)}
      otherLabel={labels.otherLabel}
      emptyDescription={labels.emptyDescription}
    />
  );
}

interface AssignSheetProps extends AssignPickerProps {
  open: boolean;
  onClose: () => void;
}

/** The mobile bottom sheet used to pick (or clear) one option from a searchable list. */
export function AssignSheet({ open, onClose, onSelect, ...picker }: AssignSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={picker.labels.title}>
      <AssignPicker
        key={String(open)}
        {...picker}
        onSelect={(next) => {
          onSelect(next);
          onClose();
        }}
      />
    </BottomSheet>
  );
}

export interface SheetSelectProps {
  options: SheetSelectOption[];
  value?: string | null;
  onChange?: (value: string | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  sheet: SheetLabels;
  /** Extra props for the desktop field (size, className, prefix, labelRender…). */
  selectProps?: Partial<SelectProps<string>>;
  /** Replaces the select with a custom trigger (e.g. a chip); the picker opens from it. */
  renderTrigger?: (ctx: {
    selected?: SheetSelectOption;
    disabled?: boolean;
    onClick?: () => void;
  }) => ReactElement;
}

/** A searchable select on desktop; on mobile the same field opens the bottom sheet used to assign quotes. */
export function SheetSelect({
  options,
  value,
  onChange,
  placeholder,
  disabled,
  isLoading,
  sheet,
  selectProps,
  renderTrigger,
}: SheetSelectProps) {
  const isDesktop = useIsDesktop();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);

  if (renderTrigger) {
    const selected = options.find((o) => o.value === value);
    const pick = (next: string | undefined) => {
      onChange?.(next);
      setPopoverOpen(false);
    };

    if (isDesktop) {
      return (
        <Popover
          trigger="click"
          placement="bottomLeft"
          arrow={false}
          open={!disabled && popoverOpen}
          onOpenChange={setPopoverOpen}
          content={
            <div className="max-h-80 w-72 overflow-y-auto">
              <AssignPicker
                options={options}
                value={value}
                onSelect={pick}
                isLoading={isLoading}
                labels={sheet}
              />
            </div>
          }
        >
          {renderTrigger({ selected, disabled })}
        </Popover>
      );
    }

    return (
      <>
        {renderTrigger({ selected, disabled, onClick: () => !disabled && setSheetOpen(true) })}
        <AssignSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          options={options}
          value={value}
          onSelect={(next) => onChange?.(next)}
          isLoading={isLoading}
          labels={sheet}
        />
      </>
    );
  }

  return (
    <>
      <Select
        {...selectProps}
        allowClear
        showSearch={isDesktop}
        optionFilterProp="label"
        placeholder={placeholder}
        disabled={disabled}
        value={value ?? undefined}
        onChange={(next) => onChange?.(next)}
        options={options.map(({ value: v, label }) => ({ value: v, label }))}
        {...(isDesktop ? {} : { open: false, onClick: () => !disabled && setSheetOpen(true) })}
      />

      {!isDesktop && (
        <AssignSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          options={options}
          value={value}
          onSelect={(next) => onChange?.(next)}
          isLoading={isLoading}
          labels={sheet}
        />
      )}
    </>
  );
}
