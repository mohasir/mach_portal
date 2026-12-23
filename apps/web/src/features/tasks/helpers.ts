import { TASK_STATUSES, type TaskStatus } from '@repo/schemas';

interface Positioned {
  id: string;
  status: string;
  position: number;
}

export function groupByStatus<T extends Positioned>(items: T[]): Record<TaskStatus, T[]> {
  const grouped = Object.fromEntries(TASK_STATUSES.map((s) => [s, [] as T[]])) as Record<
    TaskStatus,
    T[]
  >;
  for (const item of items) grouped[item.status as TaskStatus]?.push(item);
  for (const status of TASK_STATUSES) grouped[status].sort((a, b) => a.position - b.position);
  return grouped;
}

// Mirrors the server's move so the board can update before the request resolves; the server
// result replaces this on settle. `beforeId` is the task the moved one lands right before; an
// absent or unknown id means the end of the column.
export function applyMove<T extends Positioned>(
  items: T[],
  id: string,
  toStatus: TaskStatus,
  beforeId: string | null,
): T[] {
  const moving = items.find((i) => i.id === id);
  if (!moving) return items;
  const grouped = groupByStatus(items.filter((i) => i.id !== id));
  const target = grouped[toStatus];
  const found = beforeId ? target.findIndex((item) => item.id === beforeId) : -1;
  const index = found < 0 ? target.length : found;
  target.splice(index, 0, { ...moving, status: toStatus });
  return TASK_STATUSES.flatMap((status) =>
    grouped[status].map((item, position) => ({ ...item, position })),
  );
}

// The task a dragged card should land right before, or null for the end of the column.
// Dropping onto a card from above means "after it", as with dnd-kit's own reordering.
export function resolveDropBefore(
  column: { id: string }[],
  activeId: string,
  overId: string,
): string | null {
  const activeIndex = column.findIndex((item) => item.id === activeId);
  const overIndex = column.findIndex((item) => item.id === overId);
  if (activeIndex !== -1 && activeIndex < overIndex) return column[overIndex + 1]?.id ?? null;
  return overId;
}
