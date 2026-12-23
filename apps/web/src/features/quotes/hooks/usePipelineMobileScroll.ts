import { useEffect, useLayoutEffect, useRef } from 'react';
import type { PipelineColumnKey, QuoteBoard } from '../types';
import { usePipelineScrollStore } from '../pipelineScroll.store';

/**
 * Mobile shows one column at a time: remember how far the board was scrolled across navigations,
 * and bring the first column with results into view when a new search/filter resolves.
 * `resultsKey` identifies the filters `data` belongs to; undefined while stale results are shown.
 */
export function usePipelineMobileScroll(
  data: QuoteBoard | undefined,
  columns: PipelineColumnKey[],
  resultsKey?: string,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scrolledForKey = useRef(resultsKey);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (container) container.scrollLeft = usePipelineScrollStore.getState().mobileScrollLeft;
  }, []);

  // Skipped on mount to keep the restored scroll position.
  useEffect(() => {
    if (!data || !resultsKey || scrolledForKey.current === resultsKey) return;
    scrolledForKey.current = resultsKey;
    const index = columns.findIndex((column) => data[column].length > 0);
    const column = index >= 0 ? containerRef.current?.children[index] : undefined;
    column?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [resultsKey, data, columns]);

  return {
    scrollRef: containerRef,
    onScroll: (e: React.UIEvent<HTMLDivElement>) =>
      usePipelineScrollStore.getState().setMobileScrollLeft(e.currentTarget.scrollLeft),
  };
}
