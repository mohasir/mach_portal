'use client';
import { useCallback, useEffect, useRef } from 'react';
import { clearDraft, writeDraft } from '../draftCache';
import type { QuoteBuilderState } from '../quotes.store';

const WRITE_DELAY_MS = 500;

/**
 * Keeps an in-progress new quote in localStorage so leaving the builder (to create a product,
 * say) does not lose it. Writes are debounced and flushed on unmount; `clear` stops them for good.
 */
export function useQuoteDraftCache(
  key: string | null | undefined,
  state: QuoteBuilderState,
  isDirty: boolean,
) {
  const latest = useRef({ state, isDirty });
  latest.current = { state, isDirty };
  const stopped = useRef(false);

  useEffect(() => {
    if (!key || !isDirty || stopped.current) return;
    const id = setTimeout(() => writeDraft(localStorage, key, state), WRITE_DELAY_MS);
    return () => clearTimeout(id);
  }, [key, state, isDirty]);

  useEffect(
    () => () => {
      if (key && !stopped.current && latest.current.isDirty) {
        writeDraft(localStorage, key, latest.current.state);
      }
    },
    [key],
  );

  const clear = useCallback(() => {
    stopped.current = true;
    if (key) clearDraft(localStorage, key);
  }, [key]);

  return { clear };
}
