'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Divider } from 'antd';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { PageHeader } from '@/components/shared/PageHeader';
import { useCan } from '@/lib/auth/useCan';
import { useLayoutStore } from '@/lib/stores/layout.store';
import { CreateTaskModal } from './CreateTaskModal';
import { TaskDetailModal } from './TaskDetailModal';
import { TaskBoard } from './TaskBoard';
import { TaskFilters, type TaskFilterState } from './TaskFilters';

export function TasksPage() {
  const { t } = useTranslation('tasks');
  const router = useRouter();
  const pathname = usePathname();
  const openTaskId = useSearchParams().get('task');
  const can = useCan();
  const setFillViewport = useLayoutStore((s) => s.setFillViewport);
  const canCreate = can({ [RESOURCES.TASK]: [ACTIONS.CREATE] });
  const [isCreateOpen, setCreateOpen] = useState(false);
  const goCreate = () => setCreateOpen(true);
  const openTask = (id: string) => router.push(`${pathname}?task=${id}`);
  const closeTask = () => router.replace(pathname);
  const [filters, setFilters] = useState<TaskFilterState>({});
  const [total, setTotal] = useState<number>();

  useEffect(() => {
    setFillViewport(true);
    return () => setFillViewport(false);
  }, [setFillViewport]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="pb-4">
        <PageHeader
          title={t('title')}
          actionLabel={canCreate ? t('index.add') : undefined}
          onAction={canCreate ? goCreate : undefined}
          mobileAction={
            canCreate ? { icon: Plus, onClick: goCreate, ariaLabel: t('index.add') } : undefined
          }
        />
        <TaskFilters
          value={filters}
          onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
          total={total}
        />
        <Divider className="mt-3 mb-0 border-brown/30" />
      </div>

      <div className="min-h-0 flex-1">
        <TaskBoard
          query={{
            search: filters.search,
            assigneeId: filters.assigneeId,
            archived: filters.archived,
            ...(filters.subjectId ? { subjectType: 'event', subjectId: filters.subjectId } : {}),
          }}
          onOpenTask={openTask}
          onTotalChange={setTotal}
        />
      </div>
      <CreateTaskModal open={isCreateOpen} onClose={() => setCreateOpen(false)} />
      <TaskDetailModal taskId={openTaskId} onClose={closeTask} />
    </div>
  );
}
