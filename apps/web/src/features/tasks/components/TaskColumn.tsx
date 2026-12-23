'use client';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTranslation } from 'react-i18next';
import type { TaskStatus } from '@repo/schemas';
import { KanbanColumn, useKanbanDragEnabled } from '@/components/shared/Kanban';
import type { Task } from '../types';
import { TaskCard } from './TaskCard';

interface TaskColumnProps {
  status: TaskStatus;
  tasks: Task[];
  onOpen: (id: string) => void;
  /** Absent on read-only boards (archived view, no update permission). */
  onMoveTo?: (task: Task, status: TaskStatus) => void;
}

function SortableTaskCard({
  task,
  onOpen,
  onMoveTo,
}: {
  task: Task;
  onOpen: (id: string) => void;
  onMoveTo?: (status: TaskStatus) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}>
      <TaskCard
        task={task}
        onOpen={onOpen}
        onMoveTo={onMoveTo}
        dragging={isDragging}
        dragProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

export function TaskColumn({ status, tasks, onOpen, onMoveTo }: TaskColumnProps) {
  const { t } = useTranslation('tasks');
  const dragEnabled = useKanbanDragEnabled();
  // Where cards can be dragged, dragging is how they change column.
  const moveTo = (task: Task) =>
    !dragEnabled && onMoveTo ? (to: TaskStatus) => onMoveTo(task, to) : undefined;

  return (
    <KanbanColumn
      id={status}
      title={t(`status.${status}`)}
      count={tasks.length}
      emptyText={t('board.emptyColumn')}
    >
      {dragEnabled ? (
        <SortableContext
          items={tasks.map((task) => task.id)}
          strategy={verticalListSortingStrategy}
        >
          {tasks.map((task) => (
            <SortableTaskCard key={task.id} task={task} onOpen={onOpen} onMoveTo={moveTo(task)} />
          ))}
        </SortableContext>
      ) : (
        tasks.map((task) => (
          <TaskCard key={task.id} task={task} onOpen={onOpen} onMoveTo={moveTo(task)} />
        ))
      )}
    </KanbanColumn>
  );
}
