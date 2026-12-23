'use client';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { AvatarUser } from '@/components/shared/AvatarUser';
import { FilterChips, FilterChipSelect, FilterChipToggle } from '@/components/shared/FilterChips';
import { FilterToolbar } from '@/components/shared/FilterToolbar';
import { useCan } from '@/lib/auth/useCan';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { useEventOptions } from '../hooks/useEventOptions';
import { useTaskAssignees } from '../hooks/useTasks';

export interface TaskFilterState {
  search?: string;
  assigneeId?: string;
  subjectId?: string;
  archived?: boolean;
}

interface TaskFiltersProps {
  value: TaskFilterState;
  onChange: (patch: Partial<TaskFilterState>) => void;
  /** Tasks matching the current search/filters; undefined until the board has loaded. */
  total?: number;
}

const AVATAR_SIZE = 28;

/** The chips are multi-select; these filters take a single value, so the newest pick wins. */
const pickOne = (next: string[], current?: string) =>
  next.find((id) => id !== current) ?? undefined;

export function TaskFilters({ value, onChange, total }: TaskFiltersProps) {
  const { t } = useTranslation('tasks');
  const fmt = useDateFormatter();
  const can = useCan();
  const { data: assignees } = useTaskAssignees();
  const { data: events } = useEventOptions();
  const canViewArchived = can({ [RESOURCES.TASK]: [ACTIONS.VIEW_ARCHIVED] });

  const activeFilters = [value.assigneeId, value.subjectId, value.archived].filter(Boolean).length;

  return (
    <FilterToolbar
      search={value.search}
      onSearch={(search) => onChange({ search: search || undefined })}
      activeFilters={activeFilters}
      onClearFilters={() =>
        onChange({ assigneeId: undefined, subjectId: undefined, archived: undefined })
      }
      total={total}
      chips={
        <FilterChips>
          <FilterChipSelect
            label={t('filters.assignee')}
            searchable
            options={(assignees?.items ?? []).map((u) => ({
              value: u.id,
              label: u.name,
              icon: (
                <AvatarUser name={u.name} image={u.image} size={AVATAR_SIZE} showDetails={false} />
              ),
            }))}
            value={value.assigneeId ? [value.assigneeId] : []}
            onChange={(ids) => onChange({ assigneeId: pickOne(ids, value.assigneeId) })}
          />
          <FilterChipSelect
            label={t('filters.event')}
            searchable
            options={(events?.items ?? []).map((e) => ({
              value: e.id,
              label: e.eventDate ? `${e.clientName} · ${fmt.date(e.eventDate)}` : e.clientName,
            }))}
            value={value.subjectId ? [value.subjectId] : []}
            onChange={(ids) => onChange({ subjectId: pickOne(ids, value.subjectId) })}
          />
          {canViewArchived && (
            <FilterChipToggle
              label={t('filters.showArchived')}
              checked={!!value.archived}
              onChange={(archived) => onChange({ archived: archived || undefined })}
            />
          )}
        </FilterChips>
      }
    />
  );
}
