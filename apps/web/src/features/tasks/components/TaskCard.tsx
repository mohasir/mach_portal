'use client';
import type { HTMLAttributes, Ref } from 'react';
import { Card, Tag, Typography } from 'antd';
import { CalendarClock, CalendarDays } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TASK_STATUSES, type TaskPriority, type TaskStatus } from '@repo/schemas';
import { DataTableRowActions } from '@/components/shared/DataTable';
import { StatusMenu } from '@/components/shared/StatusMenu';
import { isPastDate } from '@/lib/date';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { PRIORITY_TAG_COLOR } from '../constants';
import { useTaskRowActions } from '../hooks/useTaskRowActions';
import type { Task } from '../types';
import { TaskCardAssignee } from './TaskCardAssignee';

interface TaskCardProps {
  task: Task;
  onOpen: (id: string) => void;
  /** When set, the card shows a control to move the task to another column (where dragging isn't available). */
  onMoveTo?: (status: TaskStatus) => void;
  dragProps?: HTMLAttributes<HTMLDivElement>;
  cardRef?: Ref<HTMLDivElement>;
  dragging?: boolean;
}

export function TaskCard({ task, onOpen, onMoveTo, dragProps, cardRef, dragging }: TaskCardProps) {
  const { t } = useTranslation('tasks');
  const { t: tc } = useTranslation('common');
  const rowActions = useTaskRowActions(onOpen);
  const fmt = useDateFormatter();
  const priorityTag = (
    <Tag className="m-0" color={PRIORITY_TAG_COLOR[task.priority as TaskPriority]}>
      {t(`priority.${task.priority}`)}
    </Tag>
  );
  const overdue = task.status !== 'done' && !task.isArchived && isPastDate(task.dueDate);

  return (
    <Card
      ref={cardRef}
      size="small"
      className={dragging ? 'opacity-40' : 'cursor-pointer'}
      onClick={() => onOpen(task.id)}
      {...dragProps}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        {!onMoveTo && priorityTag}
        {onMoveTo && (
          <div onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
            <StatusMenu
              label={t('board.moveTo')}
              current={{ value: task.status as TaskStatus, label: t(`status.${task.status}`) }}
              options={TASK_STATUSES.filter((status) => status !== task.status).map((status) => ({
                value: status,
                label: t(`status.${status}`),
              }))}
              onSelect={onMoveTo}
            />
          </div>
        )}
        <div
          className="ml-auto"
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <DataTableRowActions actions={rowActions(task)} label={tc('table.actions')} />
        </div>
      </div>
      <Typography.Text strong className="line-clamp-2 text-brown">
        {task.title}
      </Typography.Text>

      <div className="mt-2 flex flex-wrap items-center gap-1">
        {onMoveTo && priorityTag}
        {task.dueDate && (
          <Tag
            className="m-0"
            color={overdue ? 'red' : undefined}
            icon={<CalendarClock size={12} className="mr-1 inline" />}
          >
            {fmt.date(task.dueDate)}
          </Tag>
        )}
      </div>

      {task.subject?.label && (
        <Typography.Text type="secondary" className="mt-2 flex items-center gap-1 truncate text-xs">
          <CalendarDays size={12} className="shrink-0" />
          <span className="truncate">{task.subject.label}</span>
        </Typography.Text>
      )}

      <TaskCardAssignee task={task} />
    </Card>
  );
}
