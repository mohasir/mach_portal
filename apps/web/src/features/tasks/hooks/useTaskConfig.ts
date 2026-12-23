import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/lib/trpc/client';

export function useTaskConfig() {
  const trpc = useTRPC();
  return useQuery({ ...trpc.tasks.config.queryOptions(), staleTime: Infinity });
}
