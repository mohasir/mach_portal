import { randomUUID } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import {
  collectImageUrls,
  paginationMeta,
  type AddTaskCommentInput,
  type CreateTaskInput,
  type EditTaskCommentInput,
  type MoveTaskInput,
  type TaskBoardQuery,
  type TaskDoc,
  type TasksListQuery,
  type UpdateTaskInput,
} from '@repo/schemas';
import { AppError, ErrorCodes } from '../../lib/errors';
import type { StorageProvider } from '../../lib/storage';
import type { HistoryInput, TasksRepository, TaskPatch } from './tasks.repository';
import { computeMove } from './tasks.positions';
import {
  taskCommentEntryResource,
  taskHistoryEntryResource,
  taskResource,
  type TaskRow,
  type TaskTimelineEntry,
} from './tasks.resource';
import { resolveSubject, resolveSubjectLabels, type SubjectDeps } from './tasks.subjects';

export interface UploadedImageFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

const EXTENSION_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export interface CommentActor {
  id: string;
  canDeleteAny: boolean;
}

type ErrorCode = (typeof ErrorCodes.task)[keyof typeof ErrorCodes.task];
type TrpcCode = 'NOT_FOUND' | 'BAD_REQUEST' | 'FORBIDDEN' | 'CONFLICT';

const fail = (trpc: TrpcCode, code: ErrorCode) =>
  new TRPCError({ code: trpc, cause: new AppError(code) });

const sameJson = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export class TasksService {
  constructor(
    private repo: TasksRepository,
    private storage: StorageProvider,
    private subjects: SubjectDeps,
    // Origin that uploaded images must be served from; anything else in a document is rejected.
    private storageOrigin: string,
  ) {}

  private async present(rows: TaskRow[]) {
    const labels = await resolveSubjectLabels(
      rows.flatMap((r) =>
        r.subjectType && r.subjectId ? [{ type: r.subjectType, id: r.subjectId }] : [],
      ),
      this.subjects,
    );
    return rows.map((r) =>
      taskResource(
        r,
        r.subjectType ? (labels.get(`${r.subjectType}:${r.subjectId}`) ?? null) : null,
      ),
    );
  }

  private async presentOne(row: TaskRow) {
    return (await this.present([row]))[0]!;
  }

  private async getActiveRow(id: string): Promise<TaskRow> {
    const row = await this.repo.findRowById(id);
    if (!row) throw fail('NOT_FOUND', ErrorCodes.task.NOT_FOUND);
    if (row.archivedAt) throw fail('CONFLICT', ErrorCodes.task.ARCHIVED);
    return row;
  }

  private assertDocImages(doc: TaskDoc | null | undefined) {
    if (!doc) return;
    const prefix = `${this.storageOrigin.replace(/\/$/, '')}/`;
    if (!collectImageUrls(doc).every((url) => url.startsWith(prefix))) {
      throw fail('BAD_REQUEST', ErrorCodes.task.INVALID_DOCUMENT);
    }
  }

  private async assertAssignee(id: string | null | undefined) {
    if (id && !(await this.repo.userExists(id))) {
      throw fail('BAD_REQUEST', ErrorCodes.task.INVALID_ASSIGNEE);
    }
  }

  private async syncAttachments(taskId: string) {
    const keys = await this.repo.syncAttachments(taskId);
    await Promise.all(keys.map((key) => this.storage.delete(key)));
  }

  // Lets the editor drop pasted images that the API would reject on save.
  config() {
    return { imagePrefix: `${this.storageOrigin.replace(/\/$/, '')}/` };
  }

  async assignees() {
    return { items: await this.repo.findAssignees() };
  }

  async list(query: TasksListQuery) {
    const { items, total, paginate, page, pageSize } = await this.repo.findPaginated(query);
    const resource = await this.present(items);
    if (!paginate) return { items: resource };
    return { items: resource, pagination: paginationMeta(total, page, pageSize) };
  }

  async board(query: TaskBoardQuery) {
    return { items: await this.present(await this.repo.findBoard(query)) };
  }

  async get(id: string, { canViewHistory }: { canViewHistory: boolean }) {
    const row = await this.repo.findRowById(id);
    if (!row) throw fail('NOT_FOUND', ErrorCodes.task.NOT_FOUND);
    const { history, comments } = await this.repo.listTimeline(id);
    const timeline: TaskTimelineEntry[] = [
      ...(canViewHistory ? history.map(taskHistoryEntryResource) : []),
      ...comments.map(taskCommentEntryResource),
    ].sort((a, b) => b.at.getTime() - a.at.getTime());
    return { task: await this.presentOne(row), timeline };
  }

  async create(input: CreateTaskInput, actorId: string) {
    if (input.subjectType && input.subjectId) {
      const subject = await resolveSubject(input.subjectType, input.subjectId, this.subjects);
      if (!subject) throw fail('BAD_REQUEST', ErrorCodes.task.INVALID_SUBJECT);
    }
    await this.assertAssignee(input.assigneeId);
    this.assertDocImages(input.description);
    const created = await this.repo.create(
      {
        title: input.title,
        description: input.description ?? null,
        status: 'todo',
        priority: input.priority,
        dueDate: input.dueDate ?? null,
        assigneeId: input.assigneeId ?? null,
        subjectType: input.subjectType ?? null,
        subjectId: input.subjectId ?? null,
        createdById: actorId,
      },
      [{ type: 'created', data: { title: input.title } }],
    );
    if (input.description) await this.syncAttachments(created.id);
    return this.presentOne(created);
  }

  async update(input: UpdateTaskInput, actorId: string) {
    const current = await this.getActiveRow(input.id);
    const patch: TaskPatch = {};
    const history: HistoryInput[] = [];

    if (input.title !== undefined && input.title !== current.title) {
      patch.title = input.title;
      history.push({ type: 'title_edited', data: { from: current.title, to: input.title } });
    }
    if (input.description !== undefined) {
      this.assertDocImages(input.description);
      if (!sameJson(current.description, input.description)) {
        patch.description = input.description;
        history.push({ type: 'description_edited', data: {} });
      }
    }
    if (input.priority !== undefined && input.priority !== current.priority) {
      patch.priority = input.priority;
      history.push({
        type: 'priority_changed',
        data: { from: current.priority, to: input.priority },
      });
    }
    if (input.dueDate !== undefined && (input.dueDate ?? null) !== current.dueDate) {
      patch.dueDate = input.dueDate ?? null;
      history.push({
        type: 'due_date_changed',
        data: { from: current.dueDate, to: input.dueDate ?? null },
      });
    }
    if (input.assigneeId !== undefined && (input.assigneeId ?? null) !== current.assigneeId) {
      await this.assertAssignee(input.assigneeId);
      patch.assigneeId = input.assigneeId ?? null;
      history.push({
        type: 'assigned',
        data: { from: current.assigneeId, to: input.assigneeId ?? null },
      });
    }

    if (history.length === 0) return this.presentOne(current);
    const updated = await this.repo.update(input.id, patch, history, actorId);
    if (patch.description !== undefined) await this.syncAttachments(input.id);
    return this.presentOne(updated);
  }

  async move(input: MoveTaskInput, actorId: string) {
    const current = await this.getActiveRow(input.id);
    const sameColumn = current.status === input.status;
    const destination = await this.repo.findColumnIds(input.status);
    // beforeId is resolved against the full column: the client may be showing a filtered view,
    // so any index it computed would not match the stored order.
    const others = destination.filter((item) => item.id !== input.id);
    const before = input.beforeId ? others.findIndex((item) => item.id === input.beforeId) : -1;
    const destinationOrder = computeMove(
      destination,
      input.id,
      before < 0 ? others.length : before,
    );

    if (sameColumn && destinationOrder.every((item, i) => item.id === destination[i]?.id)) {
      return this.presentOne(current);
    }

    const positions = [...destinationOrder];
    if (!sameColumn) {
      const source = await this.repo.findColumnIds(current.status as MoveTaskInput['status']);
      positions.push(
        ...source
          .filter((item) => item.id !== input.id)
          .map((item, position) => ({ id: item.id, position })),
      );
    }

    const completedAt = input.status === 'done' ? (current.completedAt ?? new Date()) : null;
    const history: HistoryInput[] = sameColumn
      ? []
      : [{ type: 'status_changed', data: { from: current.status, to: input.status } }];
    const moved = await this.repo.move(
      input.id,
      { status: input.status, completedAt },
      positions,
      history,
      actorId,
    );
    return this.presentOne(moved);
  }

  async archive(id: string, actorId: string) {
    await this.getActiveRow(id);
    const archived = await this.repo.archive(id, actorId, {
      type: 'archived',
      data: { reason: 'manual' },
    });
    return this.presentOne(archived);
  }

  async unarchive(id: string, actorId: string) {
    const current = await this.repo.findRowById(id);
    if (!current) throw fail('NOT_FOUND', ErrorCodes.task.NOT_FOUND);
    if (!current.archivedAt) return this.presentOne(current);
    if (current.subjectType && current.subjectId) {
      const subject = await resolveSubject(current.subjectType, current.subjectId, this.subjects);
      if (!subject || subject.cancelled) {
        throw fail('CONFLICT', ErrorCodes.task.CANNOT_UNARCHIVE);
      }
    }
    const restored = await this.repo.unarchive(id, actorId, { type: 'unarchived', data: {} });
    return this.presentOne(restored);
  }

  async archiveBySubject(type: string, id: string, actorId: string) {
    const ids = await this.repo.findActiveIdsBySubject(type, id);
    if (ids.length === 0) return;
    await this.repo.archiveMany(ids, actorId, {
      type: 'archived',
      data: { reason: 'subject_cancelled' },
    });
  }

  async remove(id: string) {
    const attachments = await this.repo.findAttachments(id);
    const deleted = await this.repo.deleteById(id);
    if (!deleted) throw fail('NOT_FOUND', ErrorCodes.task.NOT_FOUND);
    const shared =
      attachments.length > 0
        ? await this.repo.findReferencedElsewhere(
            attachments.map((a) => a.url),
            id,
          )
        : new Set<string>();
    await Promise.all(
      attachments.filter((a) => !shared.has(a.url)).map((a) => this.storage.delete(a.storageKey)),
    );
    return { id };
  }

  // Uploads are always unlinked drafts: they are linked once a saved document references them
  // (see syncAttachments), so an unsaved paste is never mistaken for an orphan of the task.
  async uploadImage(file: UploadedImageFile, actorId: string) {
    const key = `tasks/draft/${randomUUID()}.${EXTENSION_BY_MIME[file.mimetype] ?? 'bin'}`;
    const { url } = await this.storage.upload({
      key,
      body: file.buffer,
      contentType: file.mimetype,
    });
    await this.repo.insertAttachment({
      taskId: null,
      storageKey: key,
      url,
      contentType: file.mimetype,
      size: file.size,
      uploadedById: actorId,
    });
    return { url };
  }

  async addComment(input: AddTaskCommentInput, actorId: string) {
    const task = await this.repo.findRowById(input.taskId);
    if (!task) throw fail('NOT_FOUND', ErrorCodes.task.NOT_FOUND);
    this.assertDocImages(input.body);
    const created = await this.repo.insertComment(input.taskId, input.body, actorId);
    await this.syncAttachments(input.taskId);
    return created;
  }

  async editComment(input: EditTaskCommentInput, actor: CommentActor) {
    const comment = await this.repo.findComment(input.commentId);
    if (!comment) throw fail('NOT_FOUND', ErrorCodes.task.COMMENT_NOT_FOUND);
    if (comment.authorId !== actor.id && !actor.canDeleteAny) {
      throw fail('FORBIDDEN', ErrorCodes.task.COMMENT_FORBIDDEN);
    }
    this.assertDocImages(input.body);
    const updated = await this.repo.updateComment(input.commentId, input.body, actor.id);
    await this.syncAttachments(comment.taskId);
    return updated;
  }

  async deleteComment(commentId: string, actor: CommentActor) {
    const comment = await this.repo.findComment(commentId);
    if (!comment) throw fail('NOT_FOUND', ErrorCodes.task.COMMENT_NOT_FOUND);
    if (comment.authorId !== actor.id && !actor.canDeleteAny) {
      throw fail('FORBIDDEN', ErrorCodes.task.COMMENT_FORBIDDEN);
    }
    await this.repo.deleteComment(commentId, actor.id);
    await this.syncAttachments(comment.taskId);
    return { id: commentId };
  }
}
