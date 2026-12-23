'use client';
import { useState } from 'react';
import { Button, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import type { TaskDoc } from '@repo/schemas';
import { useUpdateTask } from '../hooks/useTasks';
import type { Task } from '../types';
import { RichTextEditorLazy } from './RichTextEditorLazy';
import { RichTextView } from './RichTextView';

export function TaskDescriptionSection({ task, canEdit }: { task: Task; canEdit: boolean }) {
  const { t } = useTranslation('tasks');
  const { updateTask, isPending } = useUpdateTask();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<TaskDoc | null>((task.description as TaskDoc | null) ?? null);

  const save = async () => {
    try {
      await updateTask({ id: task.id, description: draft });
      setEditing(false);
    } catch {
      // Surfaced by useApiError.
    }
  };

  const startEditing = () => {
    setDraft((task.description as TaskDoc | null) ?? null);
    setEditing(true);
  };

  if (editing) {
    return (
      <div className="flex flex-col gap-2">
        <RichTextEditorLazy
          value={draft}
          onChange={setDraft}
          bordered={false}
          autoFocus
          minHeightClass="min-h-40"
          placeholder={t('form.descriptionPlaceholder')}
        />
        <div className="flex gap-2">
          <Button size="small" className="h-8" type="primary" loading={isPending} onClick={save}>
            {t('form.save')}
          </Button>
          <Button size="small" className="h-8" type="text" onClick={() => setEditing(false)}>
            {t('comments.cancel')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      role={canEdit ? 'button' : undefined}
      tabIndex={canEdit ? 0 : undefined}
      className={`-mx-2 rounded-lg px-2 py-1 ${canEdit ? 'cursor-text hover:bg-black/5' : ''}`}
      onClick={(e) => {
        // Following a link inside the description shouldn't switch to edit mode.
        if (canEdit && !(e.target as HTMLElement).closest('a')) startEditing();
      }}
      onKeyDown={(e) => {
        if (canEdit && e.key === 'Enter' && e.target === e.currentTarget) startEditing();
      }}
    >
      {task.description ? (
        <RichTextView value={task.description as TaskDoc} />
      ) : (
        <Typography.Text type="secondary">{t('form.descriptionPlaceholder')}</Typography.Text>
      )}
    </div>
  );
}
