'use client';
import { useTranslation } from 'react-i18next';
import type { CreateTaskInput } from '@repo/schemas';
import { WrapperModal } from '@/components/shared/WrapperModal';
import { useCreateTask } from '../hooks/useTasks';
import { TaskForm } from './TaskForm';

interface CreateTaskModalProps {
  open: boolean;
  onClose: () => void;
}

export function CreateTaskModal({ open, onClose }: CreateTaskModalProps) {
  const { t } = useTranslation('tasks');
  const { createTask, isPending } = useCreateTask();

  const onSubmit = async (values: CreateTaskInput) => {
    try {
      await createTask(values);
      onClose();
    } catch {
      // Surfaced by useApiError.
    }
  };

  return (
    <WrapperModal
      open={open}
      onCancel={onClose}
      className="outline-none"
      classNames={{ container: 'overflow-hidden p-0!', body: 'm-0' }}
      aria-label={t('create.title')}
      width={{ xs: '95%', md: 860 }}
      destroyOnHidden
    >
      {open && <TaskForm onSubmit={onSubmit} onCancel={onClose} isPending={isPending} />}
    </WrapperModal>
  );
}
