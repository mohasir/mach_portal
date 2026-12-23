'use client';
import { Children, useState, type ReactNode, type Ref, type UIEventHandler } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type Active,
  type DragEndEvent,
} from '@dnd-kit/core';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { KanbanDragProvider } from './context';

interface KanbanBoardProps {
  /** One `KanbanColumn` (or a component rendering one) per column. */
  children: ReactNode;
  /** Whether the user may move cards; dragging is still desktop-only. */
  canDrag?: boolean;
  /** Raw drop event: each flow decides what moving a card means. */
  onDragEnd?: (event: DragEndEvent) => void;
  /** Content shown under the pointer while dragging. */
  renderOverlay?: (active: Active) => ReactNode;
  /** The scrolling container on mobile (columns side by side). */
  scrollRef?: Ref<HTMLDivElement>;
  onScroll?: UIEventHandler<HTMLDivElement>;
}

/** Same layout and drag behavior for every kanban: snapping columns on mobile, an even grid on desktop. */
export function KanbanBoard({
  children,
  canDrag = false,
  onDragEnd,
  renderOverlay,
  scrollRef,
  onScroll,
}: KanbanBoardProps) {
  const isDesktop = useIsDesktop();
  const [active, setActive] = useState<Active | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
  const dragEnabled = isDesktop && canDrag;

  const columns = Children.toArray(children);

  const layout = isDesktop ? (
    <div className="grid h-full min-h-0 auto-cols-fr grid-flow-col gap-4">{columns}</div>
  ) : (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      className="-mx-4 flex h-full min-h-0 snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2"
    >
      {columns.map((column, i) => (
        <div key={i} className="w-[85%] max-w-80 shrink-0 snap-center">
          {column}
        </div>
      ))}
    </div>
  );

  return (
    <KanbanDragProvider value={dragEnabled}>
      {dragEnabled ? (
        <DndContext
          sensors={sensors}
          onDragStart={({ active: a }) => setActive(a)}
          onDragEnd={(event) => {
            setActive(null);
            onDragEnd?.(event);
          }}
          onDragCancel={() => setActive(null)}
        >
          {layout}
          <DragOverlay>{active && renderOverlay ? renderOverlay(active) : null}</DragOverlay>
        </DndContext>
      ) : (
        layout
      )}
    </KanbanDragProvider>
  );
}
