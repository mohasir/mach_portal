import { z } from 'zod';
import { listQuerySchema } from './pagination';

export const TASK_STATUSES = ['todo', 'in_progress', 'in_review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ['low', 'medium', 'high'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_IMAGE_MAX_SIZE_BYTES = 5 * 1024 * 1024;
export const TASK_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

const TASK_DOC_NODE_TYPES = [
  'paragraph',
  'text',
  'heading',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'codeBlock',
  'blockquote',
  'hardBreak',
  'horizontalRule',
  'image',
] as const;

const TASK_DOC_MARK_TYPES = ['bold', 'italic', 'strike', 'code', 'link'] as const;

// Documents are stored, never rendered as HTML, but a bounded size keeps a pasted blob from
// bloating the row.
const TASK_DOC_MAX_JSON_LENGTH = 200_000;

const SAFE_HREF_RE = /^(https?:|mailto:)/i;

const attrsSchema = z.record(z.string(), z.unknown());

const markSchema = z
  .object({ type: z.enum(TASK_DOC_MARK_TYPES), attrs: attrsSchema.optional() })
  .refine(
    (m) =>
      m.type !== 'link' || (typeof m.attrs?.href === 'string' && SAFE_HREF_RE.test(m.attrs.href)),
    'tasks.validation.invalidDocument',
  );

export interface TaskDocNode {
  type: (typeof TASK_DOC_NODE_TYPES)[number];
  attrs?: Record<string, unknown>;
  content?: TaskDocNode[];
  text?: string;
  marks?: z.infer<typeof markSchema>[];
}

const nodeSchema: z.ZodType<TaskDocNode> = z.lazy(() =>
  z
    .object({
      type: z.enum(TASK_DOC_NODE_TYPES),
      attrs: attrsSchema.optional(),
      content: z.array(nodeSchema).optional(),
      text: z.string().optional(),
      marks: z.array(markSchema).optional(),
    })
    .refine(
      (n) => n.type !== 'image' || typeof n.attrs?.src === 'string',
      'tasks.validation.invalidDocument',
    ),
);

export const taskDocSchema = z
  .object({ type: z.literal('doc'), content: z.array(nodeSchema).default([]) })
  .refine(
    (d) => JSON.stringify(d).length <= TASK_DOC_MAX_JSON_LENGTH,
    'tasks.validation.documentTooLarge',
  );
export type TaskDoc = z.infer<typeof taskDocSchema>;

export function collectImageUrls(doc: TaskDoc): string[] {
  const urls: string[] = [];
  const walk = (nodes: TaskDocNode[] | undefined) => {
    for (const node of nodes ?? []) {
      if (node.type === 'image' && typeof node.attrs?.src === 'string') urls.push(node.attrs.src);
      walk(node.content);
    }
  };
  walk(doc.content);
  return urls;
}

const taskFilterFields = {
  assigneeId: z.string().min(1).optional(),
  subjectType: z.string().min(1).optional(),
  subjectId: z.uuid().optional(),
  archived: z.boolean().optional(),
} as const;

export const tasksListQuerySchema = listQuerySchema.extend({
  sortBy: z.enum(['createdAt', 'dueDate', 'priority', 'title']).default('createdAt'),
  status: z.enum(TASK_STATUSES).optional(),
  ...taskFilterFields,
});
export type TasksListQuery = z.infer<typeof tasksListQuerySchema>;

export const taskBoardQuerySchema = z.object({
  search: z.string().trim().max(200).optional(),
  ...taskFilterFields,
});
export type TaskBoardQuery = z.infer<typeof taskBoardQuerySchema>;

const subjectFields = {
  subjectType: z.string().min(1).optional(),
  subjectId: z.uuid().optional(),
} as const;

const subjectBothOrNeither = (v: { subjectType?: string; subjectId?: string }) =>
  (v.subjectType === undefined) === (v.subjectId === undefined);

const taskMutableFields = {
  title: z.string().trim().min(1, 'tasks.validation.titleRequired').max(100),
  description: taskDocSchema.nullish(),
  priority: z.enum(TASK_PRIORITIES).default('medium'),
  dueDate: z.iso.date().nullish(),
  assigneeId: z.string().min(1).nullish(),
} as const;

export const createTaskSchema = z
  .object({ ...taskMutableFields, ...subjectFields })
  .refine(subjectBothOrNeither, {
    message: 'tasks.validation.subjectIncomplete',
    path: ['subjectId'],
  });
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z.object({
  id: z.uuid(),
  title: taskMutableFields.title.optional(),
  description: taskMutableFields.description,
  priority: z.enum(TASK_PRIORITIES).optional(),
  dueDate: taskMutableFields.dueDate,
  assigneeId: taskMutableFields.assigneeId,
});
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

// `beforeId` is the task the moved one lands right before, in the destination column; absent or
// null means the end of the column. Resolving the index server-side keeps filtered boards correct.
export const moveTaskSchema = z.object({
  id: z.uuid(),
  status: z.enum(TASK_STATUSES),
  beforeId: z.uuid().nullish(),
});
export type MoveTaskInput = z.infer<typeof moveTaskSchema>;

export const taskIdSchema = z.object({ id: z.uuid() });

const commentBody = taskDocSchema;
export const addTaskCommentSchema = z.object({ taskId: z.uuid(), body: commentBody });
export const editTaskCommentSchema = z.object({ commentId: z.uuid(), body: commentBody });
export const deleteTaskCommentSchema = z.object({ commentId: z.uuid() });
export type AddTaskCommentInput = z.infer<typeof addTaskCommentSchema>;
export type EditTaskCommentInput = z.infer<typeof editTaskCommentSchema>;
