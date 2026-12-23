import {
  and,
  asc,
  count,
  desc,
  eq,
  getTableColumns,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  max,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { TaskBoardQuery, TaskStatus, TasksListQuery } from '@repo/schemas';
import type { Database } from '../../db';
import { taskAttachments, taskComments, taskHistory, tasks, user } from '../../db/schema';
import { resolvePagination } from '../../lib/utils/pagination';
import { collectImageUrls, type TaskDoc } from '@repo/schemas';
import { planAttachmentSync } from './tasks.attachments';
import type { PositionedItem } from './tasks.positions';
import type { TaskCommentRow, TaskHistoryRow, TaskRow } from './tasks.resource';

export interface HistoryInput {
  type: string;
  data: Record<string, unknown>;
}

export type TaskInsert = typeof tasks.$inferInsert;
export type TaskPatch = Partial<
  Pick<
    TaskInsert,
    'title' | 'description' | 'priority' | 'dueDate' | 'assigneeId' | 'status' | 'completedAt'
  >
>;

// Uploaded images nobody referenced within this window are treated as abandoned drafts.
const STALE_DRAFT_MS = 24 * 60 * 60 * 1000;

const assignee = alias(user, 'assignee');
const creator = alias(user, 'creator');

const priorityRank = sql`case ${tasks.priority} when 'high' then 3 when 'medium' then 2 else 1 end`;
const sortColumns = {
  createdAt: tasks.createdAt,
  dueDate: tasks.dueDate,
  priority: priorityRank,
  title: tasks.title,
} as const;

type FilterQuery = Pick<
  TaskBoardQuery,
  'search' | 'assigneeId' | 'subjectType' | 'subjectId' | 'archived'
> & { status?: TaskStatus };

export class TasksRepository {
  constructor(private db: Database) {}

  private selection() {
    return {
      ...getTableColumns(tasks),
      assigneeName: assignee.name,
      assigneeImage: assignee.image,
      createdByName: creator.name,
    };
  }

  private baseQuery(db: Pick<Database, 'select'> = this.db) {
    return db
      .select(this.selection())
      .from(tasks)
      .leftJoin(assignee, eq(tasks.assigneeId, assignee.id))
      .leftJoin(creator, eq(tasks.createdById, creator.id));
  }

  private filters(q: FilterQuery): SQL | undefined {
    return and(
      q.archived ? isNotNull(tasks.archivedAt) : isNull(tasks.archivedAt),
      q.search ? ilike(tasks.title, `%${q.search}%`) : undefined,
      q.status ? eq(tasks.status, q.status) : undefined,
      q.assigneeId ? eq(tasks.assigneeId, q.assigneeId) : undefined,
      q.subjectType ? eq(tasks.subjectType, q.subjectType) : undefined,
      q.subjectId ? eq(tasks.subjectId, q.subjectId) : undefined,
    );
  }

  async findPaginated(query: TasksListQuery) {
    const where = this.filters(query);
    const orderBy = (query.sortDir === 'asc' ? asc : desc)(sortColumns[query.sortBy]);
    const { limit, offset, paginate, page, pageSize } = resolvePagination(query);
    const items: TaskRow[] = await this.baseQuery()
      .where(where)
      .orderBy(orderBy)
      .limit(limit)
      .offset(offset);
    let total = items.length;
    if (paginate) {
      const [row] = await this.db.select({ value: count() }).from(tasks).where(where);
      total = row?.value ?? 0;
    }
    return { items, total, paginate, page, pageSize };
  }

  findBoard(query: TaskBoardQuery): Promise<TaskRow[]> {
    return this.baseQuery()
      .where(this.filters(query))
      .orderBy(asc(tasks.status), asc(tasks.position), asc(tasks.createdAt));
  }

  async findRowById(id: string): Promise<TaskRow | undefined> {
    const [row] = await this.baseQuery().where(eq(tasks.id, id)).limit(1);
    return row;
  }

  // Active (non-archived) tasks of a column, in display order.
  findColumnIds(status: TaskStatus): Promise<{ id: string }[]> {
    return this.db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.status, status), isNull(tasks.archivedAt)))
      .orderBy(asc(tasks.position), asc(tasks.createdAt));
  }

  // Any non-banned user can be assigned: operators cannot call users.list, so the picker needs this.
  findAssignees() {
    return this.db
      .select({ id: user.id, name: user.name, image: user.image })
      .from(user)
      .where(sql`${user.banned} is not true`)
      .orderBy(asc(user.name));
  }

  async userExists(id: string): Promise<boolean> {
    const [row] = await this.db.select({ id: user.id }).from(user).where(eq(user.id, id)).limit(1);
    return !!row;
  }

  async create(values: TaskInsert, history: HistoryInput[]): Promise<TaskRow> {
    const id = await this.db.transaction(async (tx) => {
      const status = values.status ?? 'todo';
      const [last] = await tx
        .select({ value: max(tasks.position) })
        .from(tasks)
        .where(and(eq(tasks.status, status), isNull(tasks.archivedAt)));
      const [created] = await tx
        .insert(tasks)
        .values({ ...values, position: (last?.value ?? -1) + 1 })
        .returning({ id: tasks.id });
      await this.insertHistory(tx, created!.id, values.createdById ?? null, history);
      return created!.id;
    });
    return (await this.findRowById(id))!;
  }

  async update(
    id: string,
    patch: TaskPatch,
    history: HistoryInput[],
    actorId: string,
  ): Promise<TaskRow> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(tasks)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(tasks.id, id));
      await this.insertHistory(tx, id, actorId, history);
    });
    return (await this.findRowById(id))!;
  }

  async move(
    id: string,
    patch: Pick<TaskPatch, 'status' | 'completedAt'>,
    positions: PositionedItem[],
    history: HistoryInput[],
    actorId: string,
  ): Promise<TaskRow> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(tasks)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(tasks.id, id));
      for (const item of positions) {
        await tx.update(tasks).set({ position: item.position }).where(eq(tasks.id, item.id));
      }
      await this.insertHistory(tx, id, actorId, history);
    });
    return (await this.findRowById(id))!;
  }

  async archive(id: string, actorId: string, history: HistoryInput): Promise<TaskRow> {
    await this.archiveMany([id], actorId, history);
    return (await this.findRowById(id))!;
  }

  async archiveMany(ids: string[], actorId: string, history: HistoryInput): Promise<void> {
    if (ids.length === 0) return;
    await this.db.transaction(async (tx) => {
      const now = new Date();
      await tx
        .update(tasks)
        .set({ archivedAt: now, archivedById: actorId, updatedAt: now })
        .where(and(inArray(tasks.id, ids), isNull(tasks.archivedAt)));
      for (const id of ids) await this.insertHistory(tx, id, actorId, [history]);
    });
  }

  async unarchive(id: string, actorId: string, history: HistoryInput): Promise<TaskRow> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(tasks)
        .set({ archivedAt: null, archivedById: null, updatedAt: new Date() })
        .where(eq(tasks.id, id));
      await this.insertHistory(tx, id, actorId, [history]);
    });
    return (await this.findRowById(id))!;
  }

  async findActiveIdsBySubject(type: string, id: string): Promise<string[]> {
    const rows = await this.db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.subjectType, type), eq(tasks.subjectId, id), isNull(tasks.archivedAt)));
    return rows.map((r) => r.id);
  }

  async deleteById(id: string): Promise<boolean> {
    const deleted = await this.db.delete(tasks).where(eq(tasks.id, id)).returning({ id: tasks.id });
    return deleted.length > 0;
  }

  findAttachments(taskId: string) {
    return this.db
      .select({ url: taskAttachments.url, storageKey: taskAttachments.storageKey })
      .from(taskAttachments)
      .where(eq(taskAttachments.taskId, taskId));
  }

  // Urls that the description or a comment of any task other than `excludeTaskId` still contains.
  // Pasting an image between two tasks keeps the same url, so a file can be shared across tasks.
  async findReferencedElsewhere(urls: string[], excludeTaskId: string): Promise<Set<string>> {
    const shared = new Set<string>();
    for (const url of urls) {
      const [inTask] = await this.db
        .select({ id: tasks.id })
        .from(tasks)
        .where(
          and(ne(tasks.id, excludeTaskId), sql`position(${url} in ${tasks.description}::text) > 0`),
        )
        .limit(1);
      const [inComment] = inTask
        ? []
        : await this.db
            .select({ id: taskComments.id })
            .from(taskComments)
            .where(
              and(
                ne(taskComments.taskId, excludeTaskId),
                sql`position(${url} in ${taskComments.body}::text) > 0`,
              ),
            )
            .limit(1);
      if (inTask || inComment) shared.add(url);
    }
    return shared;
  }

  async listTimeline(taskId: string) {
    const editor = alias(user, 'editor');
    const [history, comments] = await Promise.all([
      this.db
        .select({
          id: taskHistory.id,
          type: taskHistory.type,
          data: taskHistory.data,
          changedAt: taskHistory.changedAt,
          actorId: taskHistory.changedById,
          actorName: user.name,
          actorImage: user.image,
        })
        .from(taskHistory)
        .leftJoin(user, eq(taskHistory.changedById, user.id))
        .where(eq(taskHistory.taskId, taskId)) as Promise<TaskHistoryRow[]>,
      this.db
        .select({
          id: taskComments.id,
          body: taskComments.body,
          createdAt: taskComments.createdAt,
          editedAt: taskComments.editedAt,
          authorId: taskComments.authorId,
          authorName: user.name,
          authorImage: user.image,
          editedById: taskComments.editedById,
          editedByName: editor.name,
        })
        .from(taskComments)
        .leftJoin(user, eq(taskComments.authorId, user.id))
        .leftJoin(editor, eq(taskComments.editedById, editor.id))
        .where(eq(taskComments.taskId, taskId)) as Promise<TaskCommentRow[]>,
    ]);
    return { history, comments };
  }

  async findComment(id: string) {
    const [row] = await this.db
      .select({
        id: taskComments.id,
        taskId: taskComments.taskId,
        authorId: taskComments.authorId,
      })
      .from(taskComments)
      .where(eq(taskComments.id, id))
      .limit(1);
    return row;
  }

  insertComment(taskId: string, body: TaskDoc, authorId: string) {
    return this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(taskComments)
        .values({ taskId, body, authorId })
        .returning({ id: taskComments.id, taskId: taskComments.taskId });
      await this.insertHistory(tx, taskId, authorId, [
        { type: 'comment_added', data: { commentId: created!.id } },
      ]);
      return created!;
    });
  }

  updateComment(commentId: string, body: TaskDoc, editorId: string) {
    return this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(taskComments)
        .set({ body, editedAt: new Date(), editedById: editorId })
        .where(eq(taskComments.id, commentId))
        .returning({ id: taskComments.id, taskId: taskComments.taskId });
      await this.insertHistory(tx, updated!.taskId, editorId, [
        { type: 'comment_edited', data: { commentId } },
      ]);
      return updated!;
    });
  }

  deleteComment(commentId: string, actorId: string) {
    return this.db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(taskComments)
        .where(eq(taskComments.id, commentId))
        .returning({ taskId: taskComments.taskId });
      if (!deleted) return;
      await this.insertHistory(tx, deleted.taskId, actorId, [
        { type: 'comment_deleted', data: { commentId } },
      ]);
    });
  }

  // Links uploads that are now referenced and drops the ones nothing references; returns the
  // storage keys of the dropped rows so the caller can delete the files.
  async syncAttachments(taskId: string): Promise<string[]> {
    const [task] = await this.db
      .select({ description: tasks.description })
      .from(tasks)
      .where(eq(tasks.id, taskId))
      .limit(1);
    const comments = await this.db
      .select({ body: taskComments.body })
      .from(taskComments)
      .where(eq(taskComments.taskId, taskId));
    const docs = [task?.description, ...comments.map((c) => c.body)].filter(
      (d): d is TaskDoc => !!d,
    );
    const referencedUrls = docs.flatMap(collectImageUrls);
    const staleBefore = new Date(Date.now() - STALE_DRAFT_MS);
    const attachments = await this.db
      .select({
        id: taskAttachments.id,
        taskId: taskAttachments.taskId,
        url: taskAttachments.url,
        storageKey: taskAttachments.storageKey,
        createdAt: taskAttachments.createdAt,
      })
      .from(taskAttachments)
      .where(
        or(
          eq(taskAttachments.taskId, taskId),
          and(
            isNull(taskAttachments.taskId),
            or(
              referencedUrls.length > 0 ? inArray(taskAttachments.url, referencedUrls) : undefined,
              lt(taskAttachments.createdAt, staleBefore),
            ),
          ),
        ),
      );
    const unreferenced = attachments.map((a) => a.url).filter((u) => !referencedUrls.includes(u));
    const referencedElsewhere = await this.findReferencedElsewhere(unreferenced, taskId);
    const plan = planAttachmentSync(taskId, referencedUrls, attachments, {
      staleBefore,
      referencedElsewhere,
    });
    if (plan.linkIds.length > 0) {
      await this.db
        .update(taskAttachments)
        .set({ taskId })
        .where(inArray(taskAttachments.id, plan.linkIds));
    }
    if (plan.deleteIds.length > 0) {
      await this.db.delete(taskAttachments).where(inArray(taskAttachments.id, plan.deleteIds));
    }
    return plan.deleteKeys;
  }

  insertAttachment(values: typeof taskAttachments.$inferInsert) {
    return this.db.insert(taskAttachments).values(values).returning();
  }

  private async insertHistory(
    tx: Pick<Database, 'insert'>,
    taskId: string,
    actorId: string | null,
    rows: HistoryInput[],
  ) {
    if (rows.length === 0) return;
    await tx
      .insert(taskHistory)
      .values(rows.map((r) => ({ taskId, type: r.type, data: r.data, changedById: actorId })));
  }
}
