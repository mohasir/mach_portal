import { describe, expect, it } from 'vitest';
import {
  clearDraft,
  draftCacheKey,
  dropMissingProducts,
  readDraft,
  writeDraft,
} from '../draftCache';
import { emptyBuilderState } from '../quotes.store';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const KEY = draftCacheKey('org-1', 'user-1');
const DAY = 24 * 60 * 60 * 1000;
const line = (productId: string) => ({
  key: productId,
  productId,
  quantity: 1,
  subtotal: 100,
  selections: {},
});

describe('quote draft cache', () => {
  it('scopes the key to the organization and the user', () => {
    expect(draftCacheKey('org-1', 'user-1')).not.toBe(draftCacheKey('org-2', 'user-1'));
    expect(draftCacheKey('org-1', 'user-1')).not.toBe(draftCacheKey('org-1', 'user-2'));
  });

  it('reads back what was written', () => {
    const storage = memoryStorage();
    const state = { ...emptyBuilderState(0), notes: 'call back', lines: [line('p1')] };
    writeDraft(storage, KEY, state, 1000);
    expect(readDraft(storage, KEY, 2000)).toStrictEqual(state);
  });

  it('returns null and drops an entry older than a week', () => {
    const storage = memoryStorage();
    writeDraft(storage, KEY, emptyBuilderState(0), 0);
    expect(readDraft(storage, KEY, 8 * DAY)).toBeNull();
    expect(storage.getItem(KEY)).toBeNull();
  });

  it('ignores corrupt or malformed entries', () => {
    const storage = memoryStorage();
    storage.setItem(KEY, '{not json');
    expect(readDraft(storage, KEY)).toBeNull();
    storage.setItem(KEY, JSON.stringify({ savedAt: 1, state: { notes: 'x' } }));
    expect(readDraft(storage, KEY, 2)).toBeNull();
  });

  it('clears the entry', () => {
    const storage = memoryStorage();
    writeDraft(storage, KEY, emptyBuilderState(0));
    clearDraft(storage, KEY);
    expect(readDraft(storage, KEY)).toBeNull();
  });

  it('does not throw when storage fails', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => writeDraft(broken, KEY, emptyBuilderState(0))).not.toThrow();
    expect(readDraft(broken, KEY)).toBeNull();
    expect(() => clearDraft(broken, KEY)).not.toThrow();
  });

  it('drops lines whose product no longer exists', () => {
    const state = { ...emptyBuilderState(0), lines: [line('p1'), line('gone')] };
    expect(dropMissingProducts(state, new Set(['p1'])).lines.map((l) => l.productId)).toEqual([
      'p1',
    ]);
  });
});
