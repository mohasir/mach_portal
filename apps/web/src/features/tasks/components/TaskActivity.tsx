'use client';
import { useState } from 'react';
import { Button, Tooltip, Typography } from 'antd';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { useCan } from '@/lib/auth/useCan';
import type { TaskTimelineEntry } from '../types';
import { TaskCommentForm } from './TaskCommentForm';
import { TaskComments, TaskHistory } from './TaskTimeline';

type ActivityView = 'comments' | 'history';

interface TaskActivityProps {
  taskId: string;
  entries: TaskTimelineEntry[];
}

export function TaskActivity({ taskId, entries }: TaskActivityProps) {
  const { t } = useTranslation('tasks');
  const can = useCan();
  const [view, setView] = useState<ActivityView>('comments');
  const [collapsed, setCollapsed] = useState(false);

  const views: { id: ActivityView; icon: LucideIcon }[] = [
    { id: 'comments', icon: MessageSquare },
    { id: 'history', icon: ArrowLeftRight },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-1">
        <Typography.Text strong className="text-[13px]">
          {t(`activity.${view}`)}
        </Typography.Text>
        <Button
          type="text"
          size="small"
          aria-label={collapsed ? t('activity.expand') : t('activity.collapse')}
          icon={collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          onClick={() => setCollapsed((c) => !c)}
        />
        <span className="mx-1 h-px flex-1 border-t border-dashed border-line" />
        <div className="flex gap-0.5 rounded-lg bg-surface p-0.5">
          {views.map(({ id, icon: Icon }) => (
            <Tooltip key={id} title={t(`activity.${id}`)}>
              <button
                type="button"
                aria-label={t(`activity.${id}`)}
                aria-pressed={view === id}
                className={`flex size-7 cursor-pointer items-center justify-center rounded-md ${
                  view === id ? 'bg-primary/10 text-primary' : 'text-muted hover:bg-black/5'
                }`}
                onClick={() => {
                  setView(id);
                  setCollapsed(false);
                }}
              >
                <Icon size={16} />
              </button>
            </Tooltip>
          ))}
        </div>
      </div>

      {!collapsed && (
        <>
          {view === 'comments' ? (
            <>
              {can({ [RESOURCES.TASK]: [ACTIONS.COMMENT] }) && <TaskCommentForm taskId={taskId} />}
              <TaskComments entries={entries} />
            </>
          ) : (
            <TaskHistory entries={entries} />
          )}
        </>
      )}
    </div>
  );
}
