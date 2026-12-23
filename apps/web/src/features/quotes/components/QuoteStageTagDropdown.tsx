'use client';
import { useState } from 'react';
import { Dropdown, Tag } from 'antd';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { QUOTE_STAGE, QUOTE_STAGE_TRANSITIONS, type QuoteStageId } from '@repo/schemas';
import { StatusMenuPanel } from '@/components/shared/StatusMenu';
import { useQuoteStages } from '@/features/settings';
import { useCan } from '@/lib/auth/useCan';
import { hexToRgba } from '@/lib/utils/color';
import { useApproveQuote, useCancelQuote, useUpdateQuoteStage } from '../hooks/useQuotes';
import { useQuoteStageGuard } from '../hooks/useQuoteStageGuard';

interface QuoteStageTagDropdownProps {
  quoteId: string;
  stageId: QuoteStageId;
  isDraft?: boolean;
  className?: string;
  /** Trigger label: the stage name (default) or a "Move to…" prompt (pipeline card). */
  triggerLabel?: 'stage' | 'moveTo';
  /** Shows the stage as a plain tag (e.g. archived quotes, which can't change stage). */
  readOnly?: boolean;
}

export function QuoteStageTagDropdown({
  quoteId,
  stageId,
  isDraft,
  className,
  triggerLabel = 'stage',
  readOnly,
}: QuoteStageTagDropdownProps) {
  const { t } = useTranslation('quotes');
  const { stageMap } = useQuoteStages();
  const can = useCan();
  const [open, setOpen] = useState(false);
  const { guardTransition, confirmContextHolder } = useQuoteStageGuard();
  const { updateStage } = useUpdateQuoteStage();
  const { approveQuote } = useApproveQuote();
  const { cancelQuote } = useCancelQuote();

  const currentStage = stageMap.get(stageId);
  const moveOptions = QUOTE_STAGE_TRANSITIONS[stageId];
  const canChange =
    !readOnly && can({ [RESOURCES.QUOTE]: [ACTIONS.UPDATE] }) && moveOptions.length > 0;

  if (!currentStage) return null;

  if (!canChange) {
    return (
      <Tag color={currentStage.color} className={className}>
        {currentStage.label}
      </Tag>
    );
  }

  const commitTransition = (to: QuoteStageId) => {
    if (to === QUOTE_STAGE.CONFIRMED) return approveQuote(quoteId);
    if (to === QUOTE_STAGE.CANCELLED) return cancelQuote(quoteId);
    return updateStage(quoteId, to);
  };

  const selectStage = (to: QuoteStageId) => {
    setOpen(false);
    guardTransition(quoteId, stageId, to, isDraft ?? false, () => commitTransition(to));
  };

  return (
    <>
      <Dropdown
        trigger={['click']}
        open={open}
        onOpenChange={setOpen}
        popupRender={() => (
          <StatusMenuPanel
            current={{ value: stageId, label: currentStage.label, color: currentStage.color }}
            options={moveOptions.flatMap((to) => {
              const stage = stageMap.get(to);
              return stage ? [{ value: to, label: stage.label, color: stage.color }] : [];
            })}
            onSelect={selectStage}
          />
        )}
      >
        <button
          type="button"
          className={`flex w-fit items-center gap-1 rounded-full px-3 py-1 text-xs font-medium ${className ?? ''}`}
          style={{
            backgroundColor: hexToRgba(currentStage.color, 0.15),
            color: currentStage.color,
          }}
        >
          {triggerLabel === 'moveTo' ? t('pipeline.moveTo') : currentStage.label}
          <ChevronDown size={14} />
        </button>
      </Dropdown>
      {confirmContextHolder}
    </>
  );
}
