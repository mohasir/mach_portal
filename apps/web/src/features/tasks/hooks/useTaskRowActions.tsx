'use client';
import { Archive, ArchiveRestore } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import type { RowActionItem } from '@/components/shared/DataTable';
import type { Task } from '../types';
import { useArchiveTask, useDeleteTask } from './useTasks';

/** Actions for a task's "⋯" menu; changing its status is a separate control on the card. */
export function useTaskRowActions(onOpen: (id: string) => void) {
  const { t } = useTranslation('tasks');
  const { archiveTask, unarchiveTask } = useArchiveTask();
  const { deleteTask } = useDeleteTask();

  // Failures are already surfaced by the mutations' onError.
  const swallow = () => {};

  return (task: Task): RowActionItem[] => [
    { key: 'detail', onClick: () => onOpen(task.id) },
    {
      key: task.isArchived ? 'unarchive' : 'archive',
      label: task.isArchived ? t('archive.unarchive') : t('archive.archive'),
      icon: task.isArchived ? <ArchiveRestore size={16} /> : <Archive size={16} />,
      guard: { [RESOURCES.TASK]: [ACTIONS.UPDATE] },
      onClick: () =>
        void (task.isArchived ? unarchiveTask(task.id) : archiveTask(task.id)).catch(swallow),
    },
    { type: 'divider' },
    {
      key: 'delete',
      guard: { [RESOURCES.TASK]: [ACTIONS.DELETE] },
      confirm: { title: t('detail.deleteConfirm') },
      onClick: () => void deleteTask(task.id).catch(swallow),
    },
  ];
}
