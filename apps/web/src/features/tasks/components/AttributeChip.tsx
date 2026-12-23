'use client';
import type { ComponentPropsWithRef } from 'react';

/** Compact value pill used inside an attribute row; it only gets a background while the row is hovered. */
export function AttributeChip({ className = '', ...props }: ComponentPropsWithRef<'button'>) {
  return (
    <button
      type="button"
      className={`flex h-7 max-w-full items-center gap-2 rounded-[4px] px-2 text-sm max-sm:text-base group-hover/row:bg-surface text-sm enabled:cursor-pointer disabled:cursor-default ${className}`}
      {...props}
    />
  );
}
