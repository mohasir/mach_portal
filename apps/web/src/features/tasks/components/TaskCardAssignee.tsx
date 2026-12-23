'use client';
import { useState } from 'react';
import { Avatar, Divider, Tooltip } from 'antd';
import { UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { AvatarUser } from '@/components/shared/AvatarUser';
import { AssignSheet } from '@/components/shared/SheetSelect';
import { useCan } from '@/lib/auth/useCan';
import { useIsDesktop } from '@/lib/hooks/useIsDesktop';
import { useAssigneePicker } from '../hooks/useAssigneePicker';
import { useUpdateTask } from '../hooks/useTasks';
import type { Task } from '../types';

const AVATAR_SIZE = 28;

/** The assignee on a card; tapping it opens the sheet to reassign without leaving the board. */
export function TaskCardAssignee({ task }: { task: Task }) {
  const { t } = useTranslation('tasks');
  const can = useCan();
  const isDesktop = useIsDesktop();
  const { options, labels, isLoading } = useAssigneePicker();
  const { updateTask } = useUpdateTask();
  const [open, setOpen] = useState(false);

  const canAssign = can({ [RESOURCES.TASK]: [ACTIONS.UPDATE] }) && !task.isArchived;
  // On touch devices "hover" fires on tap and eats the click that opens the sheet.
  const tooltipTrigger = isDesktop ? 'hover' : 'contextMenu';

  if (!task.assignee && !canAssign) return null;

  const assign = (assigneeId: string | undefined) =>
    updateTask({ id: task.id, assigneeId: assigneeId ?? null }).catch(() => {});

  return (
    // Also stops the sheet portal's clicks from bubbling up to the Card's onClick.
    <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <Divider className="my-2" />
      {task.assignee ? (
        <Tooltip
          trigger={tooltipTrigger}
          title={t('card.assignedTo', { name: task.assignee.name })}
        >
          <span
            onClick={canAssign ? () => setOpen(true) : undefined}
            className={canAssign ? 'cursor-pointer' : undefined}
          >
            <AvatarUser
              name={task.assignee.name ?? ''}
              image={task.assignee.image}
              size={AVATAR_SIZE}
              fontSize={14}
              showDetails={false}
            />
          </span>
        </Tooltip>
      ) : (
        <Tooltip trigger={tooltipTrigger} title={t('assign.title')}>
          <Avatar
            size={AVATAR_SIZE}
            icon={<UserPlus size={14} />}
            onClick={() => setOpen(true)}
            aria-label={t('assign.title')}
            className="cursor-pointer border border-dashed border-gray-500 bg-gray-200 text-gray-500"
          />
        </Tooltip>
      )}
      <AssignSheet
        open={open}
        onClose={() => setOpen(false)}
        options={options}
        value={task.assignee?.id}
        onSelect={(id) => void assign(id)}
        isLoading={isLoading}
        labels={labels}
      />
    </div>
  );
}
