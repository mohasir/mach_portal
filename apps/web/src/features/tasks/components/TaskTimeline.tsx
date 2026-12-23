'use client';
import { useState } from 'react';
import { Button, Dropdown, Grid, Typography } from 'antd';
import { EllipsisVertical, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ACTIONS, RESOURCES } from '@repo/guards';
import type { TaskDoc } from '@repo/schemas';
import { AvatarUser } from '@/components/shared/AvatarUser';
import { useActionConfirm } from '@/components/shared/ConfirmDialogs';
import { useSession } from '@/lib/auth/client';
import { useCan } from '@/lib/auth/useCan';
import { useDateFormatter } from '@/lib/hooks/useDateFormatter';
import { useTaskAssignees, useTaskComments } from '../hooks/useTasks';
import type { TaskTimelineEntry } from '../types';
import { RichTextEditorLazy } from './RichTextEditorLazy';
import { RichTextView } from './RichTextView';
import { describeHistoryEntry } from './timeline.helpers';

type CommentEntry = Extract<TaskTimelineEntry, { kind: 'comment' }>;
type HistoryEntry = Extract<TaskTimelineEntry, { kind: 'history' }>;

function CommentItem({ entry }: { entry: CommentEntry }) {
  const { t } = useTranslation('tasks');
  const fmt = useDateFormatter();
  const can = useCan();
  const { md } = Grid.useBreakpoint();
  const mobile = !md;
  const { data: session } = useSession();
  const { editComment, deleteComment, isPending } = useTaskComments();
  const [confirm, confirmHolder] = useActionConfirm();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<TaskDoc | null>(entry.body as TaskDoc);

  const isAuthor = entry.actor.id === session?.user.id;
  const canDelete = isAuthor || can({ [RESOURCES.TASK]: [ACTIONS.DELETE] });

  const save = async () => {
    if (!draft) return;
    try {
      await editComment({ commentId: entry.id, body: draft });
      setEditing(false);
    } catch {
      // Surfaced by useApiError.
    }
  };

  const askDelete = () =>
    confirm({
      title: t('comments.deleteConfirm'),
      okText: t('comments.delete'),
      cancelText: t('comments.cancel'),
      danger: true,
      onOk: () => deleteComment(entry.id),
    });

  const time = (
    <>
      <Typography.Text type="secondary" className="text-[11px]" title={fmt.dateTime(entry.at)}>
        {fmt.relative(entry.at)}
      </Typography.Text>
      {entry.editedAt && (
        <Typography.Text
          type="secondary"
          className="text-[11px]"
          title={t('comments.edited', {
            name: entry.editedByName ?? t('history.someone'),
            date: fmt.dateTime(entry.editedAt),
          })}
        >
          {t('comments.editedTag')}
        </Typography.Text>
      )}
    </>
  );

  const actions =
    canDelete && !editing ? (
      mobile ? (
        <Dropdown
          trigger={['click']}
          placement="bottomRight"
          menu={{
            items: [
              { key: 'edit', icon: <Pencil size={14} />, label: t('comments.edit') },
              {
                key: 'delete',
                icon: <Trash2 size={14} />,
                label: t('comments.delete'),
                danger: true,
              },
            ],
            onClick: ({ key }) => (key === 'edit' ? setEditing(true) : askDelete()),
          }}
        >
          <Button
            type="text"
            size="small"
            aria-label={t('comments.actions')}
            icon={<EllipsisVertical size={16} />}
          />
        </Dropdown>
      ) : (
        <div className="flex shrink-0 gap-1">
          <Button
            type="text"
            size="small"
            aria-label={t('comments.edit')}
            icon={<Pencil size={14} />}
            onClick={() => setEditing(true)}
          />
          <Button
            type="text"
            size="small"
            danger
            aria-label={t('comments.delete')}
            icon={<Trash2 size={14} />}
            onClick={askDelete}
          />
        </div>
      )
    ) : null;

  return (
    <div className={mobile ? 'relative' : 'flex items-start gap-3'}>
      {confirmHolder}
      <div className={mobile ? 'absolute top-0 left-0 z-10' : undefined}>
        <AvatarUser
          name={entry.actor.name ?? ''}
          image={entry.actor.image}
          size={mobile ? 40 : 28}
          fontSize={mobile ? 16 : 12}
          showDetails={false}
        />
      </div>
      <div
        className={`flex min-w-0 flex-1 flex-col gap-1 ${mobile ? 'ml-5 rounded-2xl bg-surface py-3 pr-3 pl-9' : ''}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <Typography.Text strong className="text-[13px]">
              {entry.actor.name}
            </Typography.Text>
            {!mobile && time}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {mobile && time}
            {actions}
          </div>
        </div>
        {editing ? (
          <div className="flex flex-col gap-2">
            <RichTextEditorLazy value={draft} onChange={setDraft} minHeightClass="min-h-16" />
            <div className="flex gap-2">
              <Button
                type="primary"
                size="small"
                className="h-8"
                loading={isPending}
                onClick={save}
              >
                {t('comments.save')}
              </Button>
              <Button type="text" size="small" className="h-8" onClick={() => setEditing(false)}>
                {t('comments.cancel')}
              </Button>
            </div>
          </div>
        ) : (
          <div className="text-[13px]">
            <RichTextView value={entry.body as TaskDoc} />
          </div>
        )}
      </div>
    </div>
  );
}

export function TaskComments({ entries }: { entries: TaskTimelineEntry[] }) {
  const { t } = useTranslation('tasks');
  const comments = entries.filter((e): e is CommentEntry => e.kind === 'comment');

  if (comments.length === 0) {
    return (
      <Typography.Text type="secondary" className="text-sm">
        {t('activity.noComments')}
      </Typography.Text>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {comments.map((entry) => (
        <CommentItem key={entry.id} entry={entry} />
      ))}
    </div>
  );
}

export function TaskHistory({ entries }: { entries: TaskTimelineEntry[] }) {
  const { t } = useTranslation('tasks');
  const fmt = useDateFormatter();
  const { md } = Grid.useBreakpoint();
  const mobile = !md;
  const { data: assignees } = useTaskAssignees();
  const names = new Map((assignees?.items ?? []).map((u) => [u.id, u.name]));
  const history = entries.filter((e): e is HistoryEntry => e.kind === 'history');

  if (history.length === 0) {
    return (
      <Typography.Text type="secondary" className="text-sm">
        {t('activity.noHistory')}
      </Typography.Text>
    );
  }

  return (
    <div className={`flex flex-col ${mobile ? 'gap-3' : 'gap-4'}`}>
      {history.map((entry) => {
        const sentence = describeHistoryEntry(entry, {
          t: (key, values) => t(key, values),
          userName: (id) => (id ? (names.get(id) ?? t('history.someone')) : t('history.none')),
          formatDate: (d) => fmt.date(d),
        });

        return (
          <div key={entry.id} className={mobile ? 'relative' : 'flex items-start gap-3'}>
            <div className={mobile ? 'absolute top-0 left-0 z-10' : undefined}>
              <AvatarUser
                name={entry.actor.name ?? ''}
                image={entry.actor.image}
                size={mobile ? 40 : 28}
                fontSize={mobile ? 16 : 12}
                showDetails={false}
              />
            </div>
            {mobile ? (
              <div className="ml-5 flex min-w-0 flex-col gap-1 rounded-2xl bg-surface py-3 pr-3 pl-9">
                <Typography.Text className="text-[13px]">{sentence}</Typography.Text>
                <Typography.Text type="secondary" className="text-[11px]">
                  {fmt.dateTime(entry.at)}
                </Typography.Text>
              </div>
            ) : (
              <Typography.Text className="min-w-0 flex-1 pt-0.5 text-[13px]">
                {sentence}{' '}
                <Typography.Text
                  type="secondary"
                  className="text-[11px]"
                  title={fmt.dateTime(entry.at)}
                >
                  {fmt.relative(entry.at)}
                </Typography.Text>
              </Typography.Text>
            )}
          </div>
        );
      })}
    </div>
  );
}
