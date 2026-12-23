'use client';
import { useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { Empty, Typography } from 'antd';
import type { OverlayScrollbars } from 'overlayscrollbars';
import { OverlayScrollbarsComponent } from 'overlayscrollbars-react';
import { useKanbanDragEnabled } from './context';

interface KanbanColumnProps {
  /** Drop target id reported in the board's `onDragEnd`. */
  id: string | number;
  title: string;
  count: number;
  /** Accent color (any CSS color); defaults to the theme's primary. */
  color?: string;
  /** Set to false for columns nothing can be dropped into. */
  droppable?: boolean;
  emptyText?: string;
  /** Vertical scroll to restore when the column mounts. */
  initialScrollTop?: number;
  onScrollTopChange?: (top: number) => void;
  children: ReactNode;
}

export function KanbanColumn({
  id,
  title,
  count,
  color,
  droppable = true,
  emptyText,
  initialScrollTop,
  onScrollTopChange,
  children,
}: KanbanColumnProps) {
  const dragEnabled = useKanbanDragEnabled();
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !dragEnabled || !droppable });
  const onScrollRef = useRef(onScrollTopChange);
  onScrollRef.current = onScrollTopChange;

  const scrollEvents = useMemo(
    () => ({
      initialized: (instance: OverlayScrollbars) => {
        if (initialScrollTop) instance.elements().viewport.scrollTop = initialScrollTop;
      },
      scroll: (instance: OverlayScrollbars) =>
        onScrollRef.current?.(instance.elements().viewport.scrollTop),
    }),
    [initialScrollTop],
  );

  return (
    <div
      ref={dragEnabled && droppable ? setNodeRef : undefined}
      className={`kanban-column flex h-full min-h-40 flex-col gap-2 rounded-t-lg ${
        isOver ? 'kanban-column-over' : ''
      }`}
      // The only inline style: a column color can be chosen at runtime, so it travels as a CSS variable.
      style={color ? ({ '--kanban-color': color } as CSSProperties) : undefined}
    >
      <div className="flex items-center gap-2 px-4 pt-3">
        <span className="size-2 shrink-0 rounded-full bg-[var(--kanban-color,var(--color-primary))]" />
        <Typography.Text strong className="text-brown">
          {title}
        </Typography.Text>
        <span className="rounded-md bg-surface px-1.5 py-0.5 text-xs font-medium text-muted">
          {count}
        </span>
      </div>
      <OverlayScrollbarsComponent
        className="kanban-column-scrollbar min-h-0 flex-1 p-2 pb-8"
        options={{
          overflow: { x: 'hidden' },
          scrollbars: { autoHide: 'leave', theme: 'os-theme-dark' },
        }}
        events={scrollEvents}
        defer
      >
        <div className="flex flex-col gap-2">
          {count === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={emptyText ?? false}
              className="my-4"
            />
          ) : (
            children
          )}
        </div>
      </OverlayScrollbarsComponent>
    </div>
  );
}
