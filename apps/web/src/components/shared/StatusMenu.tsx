'use client';
import { useState, type CSSProperties } from 'react';
import { Dropdown } from 'antd';
import { Check, ChevronDown } from 'lucide-react';

export interface StatusOption<T extends string | number> {
  value: T;
  label: string;
  /** Any CSS color; defaults to the theme's primary. */
  color?: string;
}

// A color can be chosen at runtime (admin-defined stages), so it travels as a CSS variable.
const colorVar = (color?: string) =>
  color ? ({ '--kanban-color': color } as CSSProperties) : undefined;

function StatusDot({ color }: { color?: string }) {
  return (
    <span
      className="size-2.5 shrink-0 rounded-full bg-[var(--kanban-color,var(--color-primary))]"
      style={colorVar(color)}
    />
  );
}

interface StatusMenuPanelProps<T extends string | number> {
  current: StatusOption<T>;
  /** The statuses the item can move to (the current one is shown on top, checked). */
  options: StatusOption<T>[];
  onSelect: (value: T) => void;
}

export function StatusMenuPanel<T extends string | number>({
  current,
  options,
  onSelect,
}: StatusMenuPanelProps<T>) {
  return (
    <div className="border-line-strong w-56 rounded-2xl border bg-white p-1.5 shadow-lg">
      <div className="flex items-center justify-between gap-2.5 rounded-xl bg-gray-100 px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <StatusDot color={current.color} />
          <span className="text-base">{current.label}</span>
        </div>
        <Check size={16} className="text-gray-400" />
      </div>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onSelect(option.value)}
          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left hover:bg-gray-50"
        >
          <StatusDot color={option.color} />
          <span className="text-base">{option.label}</span>
        </button>
      ))}
    </div>
  );
}

interface StatusMenuProps<T extends string | number> extends StatusMenuPanelProps<T> {
  /** Text of the trigger pill, e.g. "Move to…". */
  label: string;
}

/** Pill that opens the status picker; the way a kanban card changes status where dragging isn't available. */
export function StatusMenu<T extends string | number>({
  current,
  options,
  onSelect,
  label,
}: StatusMenuProps<T>) {
  const [open, setOpen] = useState(false);

  return (
    <Dropdown
      trigger={['click']}
      open={open}
      onOpenChange={setOpen}
      popupRender={() => (
        <StatusMenuPanel
          current={current}
          options={options}
          onSelect={(value) => {
            setOpen(false);
            onSelect(value);
          }}
        />
      )}
    >
      <button
        type="button"
        className="flex w-fit items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--kanban-color,var(--color-primary))_15%,transparent)] px-3 py-1 text-xs font-medium text-[var(--kanban-color,var(--color-primary))]"
        style={colorVar(current.color)}
      >
        {label}
        <ChevronDown size={14} />
      </button>
    </Dropdown>
  );
}
