'use client';
import { useEffect, useMemo } from 'react';
import type { DragEndEvent } from '@dnd-kit/core';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { TASK_STATUSES, type TaskBoardQuery, type TaskStatus } from '@repo/schemas';
import { KanbanBoard, KanbanSkeleton } from '@/components/shared/Kanban';
import { useCan } from '@/lib/auth/useCan';
import { groupByStatus, resolveDropBefore } from '../helpers';
import { useMoveTask } from '../hooks/useMoveTask';
import { useTasksBoard } from '../hooks/useTasks';
import type { Task } from '../types';
import { TaskCard } from './TaskCard';
import { TaskColumn } from './TaskColumn';

interface TaskBoardProps {
  query: TaskBoardQuery;
  onOpenTask: (id: string) => void;
  /** Tasks currently on the board, across every column. */
  onTotalChange?: (total: number | undefined) => void;
}

const isStatus = (id: unknown): id is TaskStatus =>
  (TASK_STATUSES as readonly unknown[]).includes(id);

export function TaskBoard({ query, onOpenTask, onTotalChange }: TaskBoardProps) {
  const can = useCan();
  const { data, isLoading } = useTasksBoard(query);
  const { moveTask } = useMoveTask();

  const grouped = useMemo(() => groupByStatus(data?.items ?? []), [data]);
  const canMove = can({ [RESOURCES.TASK]: [ACTIONS.UPDATE] }) && !query.archived;

  const total = data?.items.length;
  useEffect(() => {
    onTotalChange?.(total);
    return () => onTotalChange?.(undefined);
  }, [total, onTotalChange]);

  if (isLoading) return <KanbanSkeleton columns={TASK_STATUSES.length} />;

  const handleMoveTo = (task: Task, status: TaskStatus) => moveTask({ id: task.id, status });

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over) return;
    const activeId = String(active.id);
    if (isStatus(over.id)) {
      moveTask({ id: activeId, status: over.id });
      return;
    }
    const target = data?.items.find((task) => task.id === over.id);
    if (!target) return;
    const status = target.status as TaskStatus;
    moveTask({
      id: activeId,
      status,
      beforeId: resolveDropBefore(grouped[status], activeId, String(over.id)),
    });
  };

  return (
    <KanbanBoard
      canDrag={canMove}
      onDragEnd={handleDragEnd}
      renderOverlay={(active) => {
        const task = data?.items.find((item) => item.id === active.id);
        return task ? <TaskCard task={task} onOpen={onOpenTask} /> : null;
      }}
    >
      {TASK_STATUSES.map((status) => (
        <TaskColumn
          key={status}
          status={status}
          tasks={grouped[status]}
          onOpen={onOpenTask}
          onMoveTo={canMove ? handleMoveTo : undefined}
        />
      ))}
    </KanbanBoard>
  );
}
