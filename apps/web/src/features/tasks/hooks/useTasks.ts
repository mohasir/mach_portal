import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import { useTranslation } from 'react-i18next';
import type {
  AddTaskCommentInput,
  CreateTaskInput,
  EditTaskCommentInput,
  TaskBoardQuery,
  UpdateTaskInput,
} from '@repo/schemas';
import { useTRPC } from '@/lib/trpc/client';
import { useApiError } from '@/lib/error/useApiError';

export function useTasksBoard(query: TaskBoardQuery) {
  const trpc = useTRPC();
  return useQuery({ ...trpc.tasks.board.queryOptions(query), placeholderData: keepPreviousData });
}

export function useTask(id: string | undefined) {
  const trpc = useTRPC();
  return useQuery({ ...trpc.tasks.get.queryOptions({ id: id! }), enabled: !!id });
}

export function useTaskAssignees() {
  const trpc = useTRPC();
  return useQuery(trpc.tasks.assignees.queryOptions());
}

function useInvalidateTasks() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  return () => qc.invalidateQueries(trpc.tasks.pathFilter());
}

export function useCreateTask() {
  const trpc = useTRPC();
  const invalidate = useInvalidateTasks();
  const onError = useApiError();
  const mutation = useMutation(
    trpc.tasks.create.mutationOptions({ onSuccess: invalidate, onError }),
  );
  return {
    createTask: (data: CreateTaskInput) => mutation.mutateAsync(data),
    isPending: mutation.isPending,
  };
}

export function useUpdateTask() {
  const trpc = useTRPC();
  const invalidate = useInvalidateTasks();
  const onError = useApiError();
  const mutation = useMutation(
    trpc.tasks.update.mutationOptions({ onSuccess: invalidate, onError }),
  );
  return {
    updateTask: (data: UpdateTaskInput) => mutation.mutateAsync(data),
    isPending: mutation.isPending,
  };
}

export function useDeleteTask() {
  const trpc = useTRPC();
  const invalidate = useInvalidateTasks();
  const onError = useApiError();
  const mutation = useMutation(
    trpc.tasks.delete.mutationOptions({ onSuccess: invalidate, onError }),
  );
  return {
    deleteTask: (id: string) => mutation.mutateAsync({ id }),
    isPending: mutation.isPending,
  };
}

export function useArchiveTask() {
  const trpc = useTRPC();
  const invalidate = useInvalidateTasks();
  const onError = useApiError();
  const { message } = App.useApp();
  const { t } = useTranslation('tasks');
  const archive = useMutation(
    trpc.tasks.archive.mutationOptions({
      onSuccess: () => {
        message.success(t('archive.archived'));
        return invalidate();
      },
      onError,
    }),
  );
  const unarchive = useMutation(
    trpc.tasks.unarchive.mutationOptions({
      onSuccess: () => {
        message.success(t('archive.unarchived'));
        return invalidate();
      },
      onError,
    }),
  );
  return {
    archiveTask: (id: string) => archive.mutateAsync({ id }),
    unarchiveTask: (id: string) => unarchive.mutateAsync({ id }),
    isPending: archive.isPending || unarchive.isPending,
  };
}

export function useTaskComments() {
  const trpc = useTRPC();
  const invalidate = useInvalidateTasks();
  const onError = useApiError();
  const add = useMutation(
    trpc.tasks.comments.add.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const edit = useMutation(
    trpc.tasks.comments.edit.mutationOptions({ onSuccess: invalidate, onError }),
  );
  const remove = useMutation(
    trpc.tasks.comments.delete.mutationOptions({ onSuccess: invalidate, onError }),
  );
  return {
    addComment: (data: AddTaskCommentInput) => add.mutateAsync(data),
    editComment: (data: EditTaskCommentInput) => edit.mutateAsync(data),
    deleteComment: (commentId: string) => remove.mutateAsync({ commentId }),
    isPending: add.isPending || edit.isPending || remove.isPending,
  };
}
