import { describe, expect, it } from 'vitest';
import { groupsToSelect, productForLine } from '../helpers';
import type { Product } from '../types';

const quoteDate = '2026-03-02T00:00:00Z';
const before = new Date('2026-03-01T00:00:00Z');
const after = new Date('2026-03-05T00:00:00Z');

const option = (id: string, deletedAt: Date | null = null, isActive = true) =>
  ({ id, isActive, deletedAt }) as Product['optionGroups'][number]['options'][number];

const group = (
  id: string,
  options: ReturnType<typeof option>[],
  deletedAt: Date | null = null,
  isActive = true,
) => ({ id, isActive, deletedAt, options }) as Product['optionGroups'][number];

const product = (optionGroups: ReturnType<typeof group>[]) => ({ optionGroups }) as Product;

const shape = (result: Product) =>
  result.optionGroups.map((g) => [g.id, g.options.map((o) => o.id)]);

describe('productForLine', () => {
  it('drops deleted and inactive groups and options', () => {
    const result = productForLine(
      product([
        group('g1', [option('live'), option('deleted', after), option('off', null, false)]),
        group('g2', [option('a')], after),
        group('g3', [option('b')], null, false),
      ]),
      [],
    );
    expect(shape(result)).toEqual([['g1', ['live']]]);
  });

  it('keeps a selected option that is no longer offered', () => {
    const result = productForLine(
      product([group('g1', [option('live'), option('deleted', after)])]),
      ['deleted'],
    );
    expect(shape(result)).toEqual([['g1', ['live', 'deleted']]]);
  });

  it('keeps a deleted group only with its selected options', () => {
    const result = productForLine(
      product([group('g1', [option('picked', after), option('other', after)], after)]),
      ['picked'],
    );
    expect(shape(result)).toEqual([['g1', ['picked']]]);
  });

  it('keeps what was deleted after the given date, not before it', () => {
    const result = productForLine(
      product([
        group('g1', [option('later', after), option('earlier', before)]),
        group('g2', [option('c', after)], after),
      ]),
      [],
      quoteDate,
    );
    expect(shape(result)).toEqual([
      ['g1', ['later']],
      ['g2', ['c']],
    ]);
  });

  it('does not mutate the product', () => {
    const source = product([group('g1', [option('deleted', after)])]);
    productForLine(source, []);
    expect(shape(source)).toEqual([['g1', ['deleted']]]);
  });
});

describe('groupsToSelect', () => {
  it('leaves out deleted groups and those whose options were all deleted', () => {
    const select = (g: ReturnType<typeof group>) => ({ ...g, selectionType: 'select' as const });
    const source = product([
      select(group('open', [option('a')])),
      select(group('emptied', [option('b', after)])),
      select(group('never-filled', [])),
      select(group('gone', [option('c')], after)),
      { ...group('menu', [option('d')]), selectionType: 'included' as const },
    ]);
    expect(groupsToSelect(source).map((g) => g.id)).toEqual(['open', 'never-filled']);
  });
});
