import type { tasks } from '../../db/schema';

export type TaskRow = typeof tasks.$inferSelect & {
  assigneeName: string | null;
  assigneeImage: string | null;
  createdByName: string | null;
};

export const taskResource = (row: TaskRow, subjectLabel: string | null = null) => ({
  id: row.id,
  title: row.title,
  description: row.description,
  status: row.status,
  priority: row.priority,
  dueDate: row.dueDate,
  position: row.position,
  assignee: row.assigneeId
    ? { id: row.assigneeId, name: row.assigneeName, image: row.assigneeImage }
    : null,
  subject:
    row.subjectType && row.subjectId
      ? { type: row.subjectType, id: row.subjectId, label: subjectLabel }
      : null,
  createdById: row.createdById,
  createdByName: row.createdByName,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  completedAt: row.completedAt,
  archivedAt: row.archivedAt,
  isArchived: row.archivedAt !== null,
});

export type TaskResource = ReturnType<typeof taskResource>;

export interface TaskActor {
  id: string | null;
  name: string | null;
  image: string | null;
}

export interface TaskHistoryRow {
  id: string;
  type: string;
  data: unknown;
  changedAt: Date;
  actorId: string | null;
  actorName: string | null;
  actorImage: string | null;
}

export interface TaskCommentRow {
  id: string;
  body: unknown;
  createdAt: Date;
  editedAt: Date | null;
  authorId: string | null;
  authorName: string | null;
  authorImage: string | null;
  editedById: string | null;
  editedByName: string | null;
}

export const taskHistoryEntryResource = (row: TaskHistoryRow) => ({
  kind: 'history' as const,
  id: row.id,
  type: row.type,
  data: row.data,
  at: row.changedAt,
  actor: { id: row.actorId, name: row.actorName, image: row.actorImage } satisfies TaskActor,
});

export const taskCommentEntryResource = (row: TaskCommentRow) => ({
  kind: 'comment' as const,
  id: row.id,
  body: row.body,
  at: row.createdAt,
  editedAt: row.editedAt,
  editedByName: row.editedByName,
  actor: { id: row.authorId, name: row.authorName, image: row.authorImage } satisfies TaskActor,
});

export type TaskTimelineEntry =
  ReturnType<typeof taskHistoryEntryResource> | ReturnType<typeof taskCommentEntryResource>;
