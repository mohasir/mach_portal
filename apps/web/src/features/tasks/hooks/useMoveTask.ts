import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { MoveTaskInput } from '@repo/schemas';
import { useTRPC } from '@/lib/trpc/client';
import { useApiError } from '@/lib/error/useApiError';
import { applyMove } from '../helpers';
import type { Task } from '../types';

interface BoardData {
  items: Task[];
}

// Optimistic: the card jumps to its new place immediately and returns if the server refuses.
export function useMoveTask() {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const onError = useApiError();
  const boardFilter = trpc.tasks.board.queryFilter();

  const mutation = useMutation(
    trpc.tasks.move.mutationOptions({
      onMutate: async (input) => {
        await qc.cancelQueries(boardFilter);
        const snapshot = qc.getQueriesData<BoardData>(boardFilter);
        qc.setQueriesData<BoardData>(boardFilter, (old) =>
          old
            ? {
                ...old,
                items: applyMove(old.items, input.id, input.status, input.beforeId ?? null),
              }
            : old,
        );
        return { snapshot };
      },
      onError: (error, _input, context) => {
        context?.snapshot.forEach(([key, data]) => qc.setQueryData(key, data));
        onError(error);
      },
      onSettled: () => qc.invalidateQueries(trpc.tasks.pathFilter()),
    }),
  );

  return {
    moveTask: (input: MoveTaskInput) => mutation.mutate(input),
    isPending: mutation.isPending,
  };
}
