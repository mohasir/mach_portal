import type { TaskPriority } from '@repo/schemas';

// AntD preset tag colors, resolved by the theme (no hex in components).
export const PRIORITY_TAG_COLOR: Record<TaskPriority, string> = {
  low: 'default',
  medium: 'gold',
  high: 'red',
};
