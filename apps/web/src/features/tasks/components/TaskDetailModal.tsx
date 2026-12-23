'use client';
import { useState } from 'react';
import { App, Button, Divider, Input, Skeleton, Tooltip, Typography } from 'antd';
import dayjs from 'dayjs';
import { Archive, ArchiveRestore, CalendarDays, Link, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import { TASK_STATUSES, type TaskPriority, type TaskStatus } from '@repo/schemas';
import { useActionConfirm } from '@/components/shared/ConfirmDialogs';
import { WrapperAlert } from '@/components/shared/WrapperAlert';
import { WrapperDatePicker } from '@/components/shared/WrapperDatePicker';
import { StatusMenu } from '@/components/shared/StatusMenu';
import { WrapperModal } from '@/components/shared/WrapperModal';
import { useCan } from '@/lib/auth/useCan';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { copyToClipboard } from '@/lib/utils/clipboard';
import { useMoveTask } from '../hooks/useMoveTask';
import { useArchiveTask, useDeleteTask, useTask, useUpdateTask } from '../hooks/useTasks';
import type { TaskDetail } from '../types';
import { TaskAssigneeSelect } from './TaskAssigneeSelect';
import { TaskActivity } from './TaskActivity';
import { TaskDescriptionSection } from './TaskDescriptionSection';
import { AttributeRow, TaskModalShell } from './TaskModalShell';
import { TaskPrioritySelect } from './TaskPrioritySelect';

interface TaskDetailModalProps {
  taskId: string | null;
  onClose: () => void;
}

function TaskDetailContent({ data, onClose }: { data: TaskDetail; onClose: () => void }) {
  const { t } = useTranslation('tasks');
  const { t: tc } = useTranslation('common');
  const { message } = App.useApp();
  const fmt = useDateFormatter();
  const can = useCan();
  const { updateTask } = useUpdateTask();
  const { moveTask } = useMoveTask();
  const { deleteTask } = useDeleteTask();
  const { archiveTask, unarchiveTask, isPending: archiving } = useArchiveTask();
  const [confirm, confirmHolder] = useActionConfirm();
  const [titleDraft, setTitleDraft] = useState<string | null>(null);

  const { task } = data;
  const canEdit = can({ [RESOURCES.TASK]: [ACTIONS.UPDATE] }) && !task.isArchived;
  const canArchive = can({ [RESOURCES.TASK]: [ACTIONS.UPDATE] });
  const canDelete = can({ [RESOURCES.TASK]: [ACTIONS.DELETE] });

  const patch = (changes: Parameters<typeof updateTask>[0]) =>
    updateTask(changes).catch(() => undefined);

  const commitTitle = () => {
    if (titleDraft === null) return;
    const value = titleDraft.trim();
    setTitleDraft(null);
    if (value && value !== task.title) void patch({ id: task.id, title: value });
  };

  const copyLink = async () => {
    const url = `${window.location.origin}/admin/tasks?task=${task.id}`;
    if (await copyToClipboard(url)) message.success(tc('share.linkCopied'));
  };

  return (
    <>
      {confirmHolder}
      <TaskModalShell
        header={
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <Typography.Text type="secondary" className="text-xs">
                {task.subject?.label ? `${t('title')} / ${task.subject.label}` : t('title')}
              </Typography.Text>
              <div className="flex items-center gap-1">
                <Tooltip title={tc('share.copyLink')}>
                  <Button
                    size="small"
                    className="h-8"
                    type="text"
                    aria-label={tc('share.copyLink')}
                    icon={<Link size={16} />}
                    onClick={() => void copyLink()}
                  />
                </Tooltip>
                {canArchive && (
                  <Tooltip title={task.isArchived ? t('archive.unarchive') : t('archive.archive')}>
                    <Button
                      size="small"
                      className="h-8"
                      type="text"
                      loading={archiving}
                      aria-label={task.isArchived ? t('archive.unarchive') : t('archive.archive')}
                      icon={task.isArchived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
                      onClick={() =>
                        task.isArchived ? unarchiveTask(task.id) : archiveTask(task.id)
                      }
                    />
                  </Tooltip>
                )}
                {canDelete && (
                  <Tooltip title={t('detail.delete')}>
                    <Button
                      size="small"
                      className="h-8"
                      type="text"
                      danger
                      aria-label={t('detail.delete')}
                      icon={<Trash2 size={16} />}
                      onClick={() =>
                        confirm({
                          title: t('detail.deleteConfirm'),
                          okText: t('detail.delete'),
                          cancelText: t('comments.cancel'),
                          danger: true,
                          onOk: async () => {
                            await deleteTask(task.id);
                            onClose();
                          },
                        })
                      }
                    />
                  </Tooltip>
                )}
              </div>
            </div>

            <Input
              variant="borderless"
              maxLength={100}
              className="px-0 text-2xl font-bold shadow-none outline-none focus:shadow-none"
              placeholder={t('form.titlePlaceholder')}
              aria-label={t('form.title')}
              disabled={!canEdit}
              value={titleDraft ?? task.title}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onPressEnter={commitTitle}
            />
          </div>
        }
        main={
          <div className="flex flex-col gap-4">
            {task.isArchived && <WrapperAlert type="info" showIcon title={t('archive.banner')} />}

            <TaskDescriptionSection
              key={`${task.id}-${task.updatedAt}`}
              task={task}
              canEdit={canEdit}
            />
          </div>
        }
        extra={
          <div className="flex flex-col gap-4">
            <Divider className="my-1" />

            <TaskActivity taskId={task.id} entries={data.timeline} />
          </div>
        }
        asideTitle={t('form.attributes')}
        aside={
          <>
            <AttributeRow label={t('form.status')}>
              {canEdit ? (
                <StatusMenu
                  label={t(`status.${task.status}`)}
                  current={{ value: task.status as TaskStatus, label: t(`status.${task.status}`) }}
                  options={TASK_STATUSES.filter((status) => status !== task.status).map(
                    (status) => ({ value: status, label: t(`status.${status}`) }),
                  )}
                  onSelect={(status) => moveTask({ id: task.id, status })}
                />
              ) : (
                <Typography.Text>{t(`status.${task.status}`)}</Typography.Text>
              )}
            </AttributeRow>

            <AttributeRow label={t('form.priority')}>
              <TaskPrioritySelect
                disabled={!canEdit}
                value={task.priority as TaskPriority}
                onChange={(priority) => patch({ id: task.id, priority })}
              />
            </AttributeRow>

            <AttributeRow
              label={t('form.assignee')}
              onClear={
                canEdit && task.assignee
                  ? () => patch({ id: task.id, assigneeId: null })
                  : undefined
              }
            >
              <TaskAssigneeSelect
                disabled={!canEdit}
                value={task.assignee?.id}
                onChange={(assigneeId) => patch({ id: task.id, assigneeId: assigneeId ?? null })}
              />
            </AttributeRow>

            <AttributeRow
              label={t('form.dueDate')}
              onClear={
                canEdit && task.dueDate ? () => patch({ id: task.id, dueDate: null }) : undefined
              }
            >
              <WrapperDatePicker
                disabled={!canEdit}
                variant="borderless"
                size="small"
                allowClear={false}
                className="h-7 w-fit max-w-full rounded-[4px] bg-transparent px-2 text-sm max-sm:text-base [&_input]:field-sizing-content [&_input]:min-w-0 [&_input]:text-sm group-hover/row:bg-surface"
                suffixIcon={null}
                prefix={task.dueDate ? <CalendarDays size={14} className="text-primary" /> : null}
                sheetTitle={t('form.dueDate')}
                placeholder={t('form.noDueDate')}
                value={task.dueDate ? dayjs(task.dueDate) : null}
                onChange={(date) =>
                  patch({ id: task.id, dueDate: date ? date.format('YYYY-MM-DD') : null })
                }
              />
            </AttributeRow>

            <Typography.Text type="secondary" className="mt-auto pt-6 text-xs">
              {t('detail.createdBy', { name: task.createdByName ?? t('history.someone') })} ·{' '}
              {fmt.dateTime(task.createdAt)}
            </Typography.Text>
          </>
        }
      />
    </>
  );
}

export function TaskDetailModal({ taskId, onClose }: TaskDetailModalProps) {
  const { t } = useTranslation('tasks');
  const { data, isError } = useTask(taskId ?? undefined);

  return (
    <WrapperModal
      open={!!taskId}
      onCancel={onClose}
      className="outline-none"
      classNames={{ container: 'overflow-hidden p-0!', body: 'm-0' }}
      aria-label={t('detail.pageTitle')}
      width={{ xs: '95%', md: 860 }}
      destroyOnHidden
    >
      {data ? (
        <TaskDetailContent key={data.task.id} data={data} onClose={onClose} />
      ) : (
        <div className="p-7">
          {isError ? (
            <Typography.Text type="secondary">{t('detail.notFound')}</Typography.Text>
          ) : (
            <Skeleton active paragraph={{ rows: 8 }} />
          )}
        </div>
      )}
    </WrapperModal>
  );
}
