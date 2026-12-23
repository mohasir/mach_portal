'use client';
import { useTranslation } from 'react-i18next';
import { KanbanColumn, useKanbanDragEnabled } from '@/components/shared/Kanban';
import { useQuoteStages } from '@/features/settings';
import { MB } from '@/theme/antd';
import type { PipelineColumnKey, QuoteCard as QuoteCardType } from '../../types';
import { usePipelineScrollStore } from '../../pipelineScroll.store';
import { QuoteCard } from './QuoteCard';

interface PipelineColumnProps {
  column: PipelineColumnKey;
  cards: QuoteCardType[];
  highlightedId?: string;
}

export function PipelineColumn({ column, cards, highlightedId }: PipelineColumnProps) {
  const { t } = useTranslation('quotes');
  const { stageMap } = useQuoteStages();
  const dragEnabled = useKanbanDragEnabled();
  const isArchived = column === 'archived';
  // Archived isn't a stage (no admin-defined label/color) and nothing can be dropped into it.
  const stage = isArchived
    ? { label: t('pipeline.archived'), color: MB.taupe }
    : stageMap.get(column);

  return (
    <KanbanColumn
      id={column}
      title={stage?.label ?? ''}
      count={cards.length}
      color={stage?.color}
      droppable={!isArchived}
      initialScrollTop={usePipelineScrollStore.getState().columnScrollTop[column]}
      onScrollTopChange={(top) => usePipelineScrollStore.getState().setColumnScrollTop(column, top)}
    >
      {cards.map((card) => (
        <QuoteCard
          key={card.id}
          card={card}
          draggable={dragEnabled && !card.isArchived}
          highlighted={card.id === highlightedId}
        />
      ))}
    </KanbanColumn>
  );
}
