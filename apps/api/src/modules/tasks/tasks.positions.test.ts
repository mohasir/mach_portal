import { describe, expect, it } from 'vitest';
import { computeMove } from './tasks.positions';

const col = (...ids: string[]) => ids.map((id) => ({ id }));

describe('computeMove', () => {
  it('reorders inside a column with contiguous positions', () => {
    expect(computeMove(col('a', 'b', 'c'), 'a', 2)).toEqual([
      { id: 'b', position: 0 },
      { id: 'c', position: 1 },
      { id: 'a', position: 2 },
    ]);
  });

  it('inserts a task coming from another column', () => {
    expect(computeMove(col('a', 'b'), 'x', 1)).toEqual([
      { id: 'a', position: 0 },
      { id: 'x', position: 1 },
      { id: 'b', position: 2 },
    ]);
  });

  it('clamps an index beyond the end', () => {
    expect(computeMove(col('a', 'b'), 'x', 99)).toEqual([
      { id: 'a', position: 0 },
      { id: 'b', position: 1 },
      { id: 'x', position: 2 },
    ]);
  });

  it('puts the task alone in an empty column at position 0', () => {
    expect(computeMove([], 'x', 5)).toEqual([{ id: 'x', position: 0 }]);
  });

  it('returns the same order when moved to its own index', () => {
    expect(computeMove(col('a', 'b', 'c'), 'b', 1)).toEqual([
      { id: 'a', position: 0 },
      { id: 'b', position: 1 },
      { id: 'c', position: 2 },
    ]);
  });
});
