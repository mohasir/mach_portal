'use client';
import { useState } from 'react';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import type { TaskDoc } from '@repo/schemas';
import { useTaskComments } from '../hooks/useTasks';
import { RichTextEditorLazy } from './RichTextEditorLazy';

interface TaskCommentFormProps {
  taskId: string;
}

const isEmptyDoc = (doc: TaskDoc | null) =>
  !doc ||
  doc.content.every(
    (node) => node.type === 'paragraph' && (!node.content || node.content.length === 0),
  );

export function TaskCommentForm({ taskId }: TaskCommentFormProps) {
  const { t } = useTranslation('tasks');
  const { addComment, isPending } = useTaskComments();
  const [doc, setDoc] = useState<TaskDoc | null>(null);
  // Remounting the editor is the simplest way to clear it after posting.
  const [resetKey, setResetKey] = useState(0);

  const submit = async () => {
    if (isEmptyDoc(doc) || !doc) return;
    try {
      await addComment({ taskId, body: doc });
      setDoc(null);
      setResetKey((k) => k + 1);
    } catch {
      // Surfaced by useApiError.
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <RichTextEditorLazy
        key={resetKey}
        value={doc}
        onChange={setDoc}
        placeholder={t('comments.placeholder')}
        minHeightClass="min-h-16"
      />
      <Button
        type="primary"
        loading={isPending}
        disabled={isEmptyDoc(doc)}
        onClick={submit}
        className="self-end"
      >
        {t('comments.add')}
      </Button>
    </div>
  );
}
