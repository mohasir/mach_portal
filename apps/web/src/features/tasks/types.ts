import type { RouterOutputs } from '@/lib/trpc/types';

export type Task = RouterOutputs['tasks']['board']['items'][number];
export type TaskDetail = RouterOutputs['tasks']['get'];
export type TaskTimelineEntry = TaskDetail['timeline'][number];
export type TaskAssignee = RouterOutputs['tasks']['assignees']['items'][number];
