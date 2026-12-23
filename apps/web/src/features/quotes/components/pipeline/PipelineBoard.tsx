'use client';
import { useEffect, useRef } from 'react';
import type { DragEndEvent } from '@dnd-kit/core';
import {
  QUOTE_STAGE,
  type QuoteStageId,
  type QuotesFilters,
  type QuotesViewOptions,
} from '@repo/schemas';
import { KanbanBoard, KanbanSkeleton } from '@/components/shared/Kanban';
import { useQuoteStages } from '@/features/settings';
import { usePipelineBoard, usePipelineTransitions } from '../../hooks/usePipelineBoard';
import { useQuoteStageGuard } from '../../hooks/useQuoteStageGuard';
import { usePipelineMobileScroll } from '../../hooks/usePipelineMobileScroll';
import { countActiveFilters } from '../../helpers';
import type { PipelineColumnKey, QuoteCard as QuoteCardType } from '../../types';
import { PipelineColumn } from './PipelineColumn';
import { QuoteCardPreview } from './QuoteCardPreview';

interface PipelineBoardProps {
  filters: QuotesFilters;
  viewOptions: QuotesViewOptions;
  /** Holds the query until the view options are known. */
  ready: boolean;
  /** True while the previous board is still shown for a new search/filter. */
  onSearchingChange?: (searching: boolean) => void;
  /** Cards currently on the board, across every column. */
  onTotalChange?: (total: number | undefined) => void;
}

export function PipelineBoard({
  filters,
  viewOptions,
  ready,
  onSearchingChange,
  onTotalChange,
}: PipelineBoardProps) {
  const { guardTransition, confirmContextHolder } = useQuoteStageGuard();
  const { orderedIds } = useQuoteStages();
  const boardQuery = { ...filters, ...viewOptions };
  const { data, isLoading, isPlaceholderData } = usePipelineBoard(boardQuery, ready);
  const { moveStage, approve, cancel } = usePipelineTransitions(boardQuery);

  const columns: PipelineColumnKey[] = viewOptions.includeArchived
    ? [...orderedIds, 'archived']
    : orderedIds;

  // A search/filter narrowed the whole board down to one quote: point it out.
  const isFiltered = !!filters.search || countActiveFilters(filters) > 0;
  const results = data && !isPlaceholderData ? columns.flatMap((column) => data[column]) : [];
  const highlightedId = isFiltered && results.length === 1 ? results[0]?.id : undefined;

  useEffect(() => {
    onSearchingChange?.(isPlaceholderData);
    return () => onSearchingChange?.(false);
  }, [isPlaceholderData, onSearchingChange]);

  const total = data ? columns.reduce((sum, column) => sum + data[column].length, 0) : undefined;
  useEffect(() => {
    onTotalChange?.(total);
    return () => onTotalChange?.(undefined);
  }, [total, onTotalChange]);

  const commitTransition = (id: string, to: QuoteStageId) => {
    if (to === QUOTE_STAGE.CONFIRMED) return approve(id);
    if (to === QUOTE_STAGE.CANCELLED) return cancel(id);
    return moveStage(id, to);
  };

  // A guarded transition may wait on a confirmation; by the time it commits, filters can have
  // changed, so it goes through the latest board query instead of the one from the drop.
  const latestCommit = useRef(commitTransition);
  useEffect(() => {
    latestCommit.current = commitTransition;
  });

  const runTransition = (id: string, from: QuoteStageId, to: QuoteStageId, isDraft: boolean) => {
    // The board on screen still belongs to the previous filters, so the optimistic move would
    // land in a cache entry that isn't shown yet; the card would snap back under a success toast.
    if (isPlaceholderData) return;
    guardTransition(id, from, to, isDraft, () => latestCommit.current(id, to));
  };

  const mobileScroll = usePipelineMobileScroll(
    data,
    columns,
    isPlaceholderData ? undefined : JSON.stringify(boardQuery),
  );

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const dragged = active.data.current as { card: QuoteCardType } | undefined;
    if (!over || !dragged) return;
    const toStage = over.id as QuoteStageId;
    const fromStage = dragged.card.stageId as QuoteStageId;
    if (fromStage === toStage) return;
    runTransition(dragged.card.id, fromStage, toStage, dragged.card.isDraft);
  };

  return (
    <div className="h-full min-h-0">
      {isLoading || !data ? (
        <KanbanSkeleton columns={orderedIds.length} />
      ) : (
        <KanbanBoard
          canDrag
          onDragEnd={handleDragEnd}
          renderOverlay={(active) => {
            const dragged = active.data.current as { card: QuoteCardType } | undefined;
            return dragged ? <QuoteCardPreview card={dragged.card} /> : null;
          }}
          {...mobileScroll}
        >
          {columns.map((column) => (
            <PipelineColumn
              key={column}
              column={column}
              cards={data[column]}
              highlightedId={highlightedId}
            />
          ))}
        </KanbanBoard>
      )}
      {confirmContextHolder}
    </div>
  );
}
