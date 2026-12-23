'use client';
import { useTranslation } from 'react-i18next';
import { AvatarUser } from '@/components/shared/AvatarUser';
import { SheetSelect } from '@/components/shared/SheetSelect';
import { useAssigneePicker } from '../hooks/useAssigneePicker';
import { AttributeChip } from './AttributeChip';

interface TaskAssigneeSelectProps {
  value?: string | null;
  onChange?: (assigneeId: string | undefined) => void;
  disabled?: boolean;
}

export function TaskAssigneeSelect({ value, onChange, disabled }: TaskAssigneeSelectProps) {
  const { t } = useTranslation('tasks');
  const { options, labels, isLoading } = useAssigneePicker();

  return (
    <SheetSelect
      value={value}
      onChange={onChange}
      disabled={disabled}
      isLoading={isLoading}
      options={options}
      sheet={labels}
      renderTrigger={({ selected, disabled: isDisabled, ...triggerProps }) => (
        <AttributeChip disabled={isDisabled} {...triggerProps}>
          {selected ? (
            <>
              <AvatarUser
                name={selected.label}
                image={selected.image}
                size={20}
                fontSize={10}
                showDetails={false}
              />
              <span className="truncate">{selected.label}</span>
            </>
          ) : (
            <span className="text-(--ant-color-text-placeholder)">{t('form.noAssignee')}</span>
          )}
        </AttributeChip>
      )}
    />
  );
}
