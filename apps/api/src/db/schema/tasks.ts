import {
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { user } from './auth';

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    title: text('title').notNull(),
    // TipTap JSON document.
    description: jsonb('description'),
    status: text('status').notNull().default('todo'),
    priority: text('priority').notNull().default('medium'),
    dueDate: date('due_date', { mode: 'string' }),
    // Order inside a status column (0-based).
    position: integer('position').notNull().default(0),
    assigneeId: text('assignee_id').references(() => user.id, { onDelete: 'set null' }),
    // Polymorphic link, resolved by modules/tasks/tasks.subjects.ts; null on standalone tasks.
    subjectType: text('subject_type'),
    subjectId: uuid('subject_id'),
    createdById: text('created_by_id').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    completedAt: timestamp('completed_at'),
    archivedAt: timestamp('archived_at'),
    archivedById: text('archived_by_id').references(() => user.id, { onDelete: 'set null' }),
  },
  (t) => [
    check(
      'tasks_subject_both_or_neither',
      sql`(${t.subjectType} IS NULL) = (${t.subjectId} IS NULL)`,
    ),
    index('tasks_status_position_idx').on(t.status, t.position),
    index('tasks_subject_idx').on(t.subjectType, t.subjectId),
    index('tasks_assignee_idx').on(t.assigneeId),
    index('tasks_due_date_idx').on(t.dueDate),
    index('tasks_archived_at_idx').on(t.archivedAt),
  ],
);

export const taskComments = pgTable('task_comments', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id')
    .notNull()
    .references(() => tasks.id, { onDelete: 'cascade' }),
  body: jsonb('body').notNull(),
  authorId: text('author_id').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  editedAt: timestamp('edited_at'),
  editedById: text('edited_by_id').references(() => user.id, { onDelete: 'set null' }),
});

// Append-only activity log, same pattern as `event_history`. `data` shape varies by `type`.
export const taskHistory = pgTable('task_history', {
  id: uuid('id').primaryKey().defaultRandom(),
  taskId: uuid('task_id')
    .notNull()
    .references(() => tasks.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  data: jsonb('data').notNull(),
  changedById: text('changed_by_id').references(() => user.id, { onDelete: 'set null' }),
  changedAt: timestamp('changed_at').defaultNow().notNull(),
});

export const taskAttachments = pgTable('task_attachments', {
  id: uuid('id').primaryKey().defaultRandom(),
  // Null until the task is first saved: images pasted into the create form are uploaded early.
  taskId: uuid('task_id').references(() => tasks.id, { onDelete: 'cascade' }),
  storageKey: text('storage_key').notNull(),
  url: text('url').notNull(),
  contentType: text('content_type').notNull(),
  size: integer('size').notNull(),
  uploadedById: text('uploaded_by_id').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
