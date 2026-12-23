export interface PositionedItem {
  id: string;
  position: number;
}

// Returns the new 0-based positions of the whole destination column after `movingId` is
// inserted at `toIndex`. `column` is the destination column's current order.
export function computeMove(
  column: { id: string }[],
  movingId: string,
  toIndex: number,
): PositionedItem[] {
  const without = column.filter((item) => item.id !== movingId);
  const index = Math.min(Math.max(toIndex, 0), without.length);
  const ordered = [...without.slice(0, index), { id: movingId }, ...without.slice(index)];
  return ordered.map((item, position) => ({ id: item.id, position }));
}
