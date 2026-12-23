'use client';
import { useTranslation } from 'react-i18next';
import { LayoutGrid } from 'lucide-react';
import { SheetSelect } from '@/components/shared/SheetSelect';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { useEventOptions } from '../hooks/useEventOptions';
import { AttributeChip } from './AttributeChip';

interface TaskEventSelectProps {
  value?: string | null;
  onChange?: (eventId: string | undefined) => void;
  disabled?: boolean;
}

export function TaskEventSelect({ value, onChange, disabled }: TaskEventSelectProps) {
  const { t } = useTranslation('tasks');
  const fmt = useDateFormatter();
  const { data, isLoading } = useEventOptions();

  return (
    <SheetSelect
      value={value}
      onChange={onChange}
      disabled={disabled}
      renderTrigger={({ selected, disabled: isDisabled, ...triggerProps }) => (
        <AttributeChip disabled={isDisabled} {...triggerProps}>
          {selected ? (
            <>
              <LayoutGrid size={14} className="shrink-0 text-primary" />
              <span className="truncate">{selected.label}</span>
            </>
          ) : (
            <span className="text-(--ant-color-text-placeholder)">{t('form.noEvent')}</span>
          )}
        </AttributeChip>
      )}
      isLoading={isLoading}
      options={(data?.items ?? []).map((e) => {
        const date = e.eventDate ? fmt.date(e.eventDate) : undefined;
        return {
          value: e.id,
          label: date ? `${e.clientName} · ${date}` : e.clientName,
          name: e.clientName,
          description: date,
        };
      })}
      sheet={{
        title: t('eventPicker.title'),
        searchPlaceholder: t('eventPicker.placeholder'),
        currentLabel: t('assign.currentLabel'),
        otherLabel: t('assign.otherLabel'),
        emptyDescription: t('eventPicker.empty'),
        removeAriaLabel: t('eventPicker.remove'),
      }}
    />
  );
}
