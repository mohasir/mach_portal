import { useQuery } from '@tanstack/react-query';
import { useTRPC } from '@/lib/trpc/client';

// Events a task can be linked to (and filtered by). Capped to the most recent 100.
export function useEventOptions() {
  const trpc = useTRPC();
  return useQuery(
    trpc.events.list.queryOptions({
      segment: 'all',
      sortBy: 'eventDate',
      sortDir: 'desc',
      pageSize: 100,
    }),
  );
}
