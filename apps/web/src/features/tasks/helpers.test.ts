import { describe, expect, it } from 'vitest';
import { applyMove, groupByStatus, resolveDropBefore } from './helpers';

const t = (id: string, status: string, position: number) => ({ id, status, position });

describe('groupByStatus', () => {
  it('returns all four columns, empty ones included, ordered by position', () => {
    const grouped = groupByStatus([t('b', 'todo', 1), t('a', 'todo', 0), t('c', 'done', 0)]);
    expect(Object.keys(grouped)).toEqual(['todo', 'in_progress', 'in_review', 'done']);
    expect(grouped.todo.map((x) => x.id)).toEqual(['a', 'b']);
    expect(grouped.in_progress).toEqual([]);
    expect(grouped.done.map((x) => x.id)).toEqual(['c']);
  });
});

describe('applyMove', () => {
  const items = [t('a', 'todo', 0), t('b', 'todo', 1), t('c', 'todo', 2), t('x', 'done', 0)];

  it('moves across columns right before the given task and renumbers both', () => {
    const grouped = groupByStatus(applyMove(items, 'b', 'done', 'x'));
    expect(grouped.todo.map((i) => [i.id, i.position])).toEqual([
      ['a', 0],
      ['c', 1],
    ]);
    expect(grouped.done.map((i) => [i.id, i.position])).toEqual([
      ['b', 0],
      ['x', 1],
    ]);
  });

  it('reorders inside the same column', () => {
    const next = groupByStatus(applyMove(items, 'c', 'todo', 'a'));
    expect(next.todo.map((i) => i.id)).toEqual(['c', 'a', 'b']);
  });

  it('appends to the end when there is no beforeId', () => {
    const next = groupByStatus(applyMove(items, 'a', 'done', null));
    expect(next.done.map((i) => i.id)).toEqual(['x', 'a']);
  });

  it('appends to the end when beforeId is not in the destination column', () => {
    const next = groupByStatus(applyMove(items, 'a', 'done', 'ghost'));
    expect(next.done.map((i) => i.id)).toEqual(['x', 'a']);
  });

  it('does not mutate the input', () => {
    const snapshot = JSON.stringify(items);
    applyMove(items, 'a', 'done', 'x');
    expect(JSON.stringify(items)).toBe(snapshot);
  });
});

describe('resolveDropBefore', () => {
  const column = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('drops before the target when coming from another column', () => {
    expect(resolveDropBefore(column, 'x', 'b')).toBe('b');
  });

  it('drops before the target when moving up inside the column', () => {
    expect(resolveDropBefore(column, 'c', 'a')).toBe('a');
  });

  it('drops after the target when moving down inside the column', () => {
    expect(resolveDropBefore(column, 'a', 'b')).toBe('c');
  });

  it('drops at the end when moving down onto the last task', () => {
    expect(resolveDropBefore(column, 'a', 'c')).toBeNull();
  });
});
