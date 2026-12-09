import { periodStartContaining, type BillingPeriod } from '@repo/schemas';
import type { QuoteBuilderState } from './quotes.store';

const KEY_PREFIX = 'oravi:quote-draft:';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

interface DraftEntry {
  savedAt: number;
  state: QuoteBuilderState;
}

/** Scoped to organization and user so a shared browser never offers someone else's draft. */
export function draftCacheKey(organizationId: string, userId: string): string {
  return `${KEY_PREFIX}${organizationId}:${userId}`;
}

function isEntry(value: unknown): value is DraftEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<DraftEntry>;
  return (
    typeof entry.savedAt === 'number' &&
    !!entry.state &&
    typeof entry.state === 'object' &&
    Array.isArray(entry.state.lines)
  );
}

export function readDraft(
  storage: DraftStorage,
  key: string,
  now: number = Date.now(),
): QuoteBuilderState | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const entry: unknown = JSON.parse(raw);
    if (!isEntry(entry) || now - entry.savedAt > MAX_AGE_MS) {
      storage.removeItem(key);
      return null;
    }
    return entry.state;
  } catch {
    return null;
  }
}

export function writeDraft(
  storage: DraftStorage,
  key: string,
  state: QuoteBuilderState,
  now: number = Date.now(),
): void {
  try {
    storage.setItem(key, JSON.stringify({ savedAt: now, state } satisfies DraftEntry));
  } catch {
    // Storage can be full or blocked (private mode); the draft just isn't kept.
  }
}

export function clearDraft(storage: DraftStorage, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Nothing to clean up when storage is unavailable.
  }
}

/** Lines whose product was deleted since the draft was saved can no longer be quoted. */
export function dropMissingProducts(
  state: QuoteBuilderState,
  productIds: ReadonlySet<string>,
): QuoteBuilderState {
  return { ...state, lines: state.lines.filter((line) => productIds.has(line.productId)) };
}

/**
 * Aligns line periods with what the catalog says today: a product may have become one-off,
 * changed its period, or turned recurring after the draft or quote was saved.
 */
export function syncLinePeriods(
  state: QuoteBuilderState,
  products: ReadonlyMap<string, BillingPeriod | null>,
  today?: string,
): QuoteBuilderState {
  const lines = state.lines.map((line) => {
    if (!products.has(line.productId)) return line;
    const current = products.get(line.productId) ?? null;
    if (!current) {
      const rest = { ...line };
      delete rest.periodType;
      delete rest.periodStart;
      return rest;
    }
    if (line.periodType === current && line.periodStart) return line;
    const anchor = line.periodStart ?? today;
    if (!anchor) return line;
    return { ...line, periodType: current, periodStart: periodStartContaining(current, anchor) };
  });
  return { ...state, lines };
}
