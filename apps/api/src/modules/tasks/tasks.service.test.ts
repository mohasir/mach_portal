import { describe, expect, it, vi } from 'vitest';
import type { StorageProvider } from '../../lib/storage';
import { ErrorCodes } from '../../lib/errors';
import type { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';

const TASK_ID = '00000000-0000-4000-8000-000000000001';
const EVENT_ID = '00000000-0000-4000-8000-000000000002';
const COMMENT_ID = '00000000-0000-4000-8000-000000000003';
const ORIGIN = 'https://cdn.example';

const row = (overrides: Record<string, unknown> = {}) => ({
  id: TASK_ID,
  title: 'Sticker design',
  description: null as unknown,
  status: 'todo',
  priority: 'medium',
  dueDate: null as string | null,
  position: 0,
  assigneeId: null as string | null,
  subjectType: null as string | null,
  subjectId: null as string | null,
  createdById: 'u1',
  createdAt: new Date('2026-12-01'),
  updatedAt: new Date('2026-12-01'),
  completedAt: null as Date | null,
  archivedAt: null as Date | null,
  archivedById: null as string | null,
  assigneeName: null,
  assigneeImage: null,
  createdByName: 'Ana',
  ...overrides,
});

const comment = (overrides: Record<string, unknown> = {}) => ({
  id: COMMENT_ID,
  taskId: TASK_ID,
  authorId: 'u1',
  ...overrides,
});

const doc = (...content: unknown[]) => ({ type: 'doc' as const, content: content as never[] });
const para = (t: string) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });

function makeFakes() {
  const repo = {
    findRowById: vi.fn().mockResolvedValue(row()),
    findColumnIds: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockImplementation(async (values) => row(values)),
    update: vi.fn().mockImplementation(async (_id, patch) => row(patch)),
    move: vi.fn().mockResolvedValue(row()),
    archive: vi.fn().mockResolvedValue(row({ archivedAt: new Date() })),
    unarchive: vi.fn().mockResolvedValue(row()),
    findActiveIdsBySubject: vi.fn().mockResolvedValue([]),
    archiveMany: vi.fn().mockResolvedValue(undefined),
    userExists: vi.fn().mockResolvedValue(true),
    findComment: vi.fn().mockResolvedValue(comment()),
    insertComment: vi.fn().mockResolvedValue(comment()),
    updateComment: vi.fn().mockResolvedValue(comment()),
    deleteComment: vi.fn().mockResolvedValue(undefined),
    findAttachments: vi.fn().mockResolvedValue([]),
    findReferencedElsewhere: vi.fn().mockResolvedValue(new Set<string>()),
    deleteById: vi.fn().mockResolvedValue(true),
    syncAttachments: vi.fn().mockResolvedValue([]),
    insertAttachment: vi.fn().mockResolvedValue([]),
    findAssignees: vi.fn().mockResolvedValue([{ id: 'u1', name: 'Ana', image: null }]),
    listTimeline: vi.fn().mockResolvedValue({
      history: [
        {
          id: 'h1',
          type: 'created',
          data: {},
          changedAt: new Date('2026-12-02'),
          actorId: 'u1',
          actorName: 'Ana',
          actorImage: null,
        },
      ],
      comments: [
        {
          id: COMMENT_ID,
          body: doc(para('hola')),
          createdAt: new Date('2026-12-03'),
          editedAt: null,
          editedByName: null,
          authorId: 'u1',
          authorName: 'Ana',
          authorImage: null,
        },
      ],
    }),
  };
  const events = {
    findTaskSubject: vi.fn().mockResolvedValue({
      clientName: 'Cliente Uno',
      eventDate: '2026-10-20',
      quoteCancelled: false,
    }),
  };
  const storage = {
    upload: vi.fn().mockImplementation(async ({ key }) => ({ key, url: `${ORIGIN}/${key}` })),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  const service = new TasksService(
    repo as unknown as TasksRepository,
    storage as unknown as StorageProvider,
    { events },
    ORIGIN,
  );
  return { service, repo, events, storage };
}

const rejectsWith = (p: Promise<unknown>, code: string) =>
  expect(p).rejects.toMatchObject({ cause: { code } });

describe('TasksService.create', () => {
  it('appends to todo and writes a created history row', async () => {
    const { service, repo } = makeFakes();
    await service.create({ title: 'Sticker design', priority: 'medium' }, 'u1');
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Sticker design', status: 'todo', createdById: 'u1' }),
      [{ type: 'created', data: { title: 'Sticker design' } }],
    );
  });

  it('rejects an unknown subjectType', async () => {
    const { service } = makeFakes();
    await rejectsWith(
      service.create(
        { title: 'x', priority: 'low', subjectType: 'project', subjectId: EVENT_ID },
        'u1',
      ),
      ErrorCodes.task.INVALID_SUBJECT,
    );
  });

  it('rejects a subject id that does not exist', async () => {
    const { service, events } = makeFakes();
    events.findTaskSubject.mockResolvedValue(undefined);
    await rejectsWith(
      service.create(
        { title: 'x', priority: 'low', subjectType: 'event', subjectId: EVENT_ID },
        'u1',
      ),
      ErrorCodes.task.INVALID_SUBJECT,
    );
  });

  it('rejects an assignee that does not exist', async () => {
    const { service, repo } = makeFakes();
    repo.userExists.mockResolvedValue(false);
    await rejectsWith(
      service.create({ title: 'x', priority: 'low', assigneeId: 'ghost' }, 'u1'),
      ErrorCodes.task.INVALID_ASSIGNEE,
    );
  });

  it('rejects a document with an image outside the storage origin', async () => {
    const { service } = makeFakes();
    const description = doc({ type: 'image', attrs: { src: 'https://evil.example/p.png' } });
    await rejectsWith(
      service.create({ title: 'x', priority: 'low', description }, 'u1'),
      ErrorCodes.task.INVALID_DOCUMENT,
    );
  });

  it('accepts an image from the storage origin and syncs attachments', async () => {
    const { service, repo } = makeFakes();
    const description = doc({ type: 'image', attrs: { src: `${ORIGIN}/tasks/draft/a.png` } });
    await service.create({ title: 'x', priority: 'low', description }, 'u1');
    expect(repo.syncAttachments).toHaveBeenCalledWith(TASK_ID);
  });
});

describe('TasksService.update', () => {
  it('writes one history row per changed field', async () => {
    const { service, repo } = makeFakes();
    await service.update(
      { id: TASK_ID, title: 'New title', priority: 'high', dueDate: '2026-12-30' },
      'u2',
    );
    const history = repo.update.mock.calls[0]![2];
    expect(history).toEqual([
      { type: 'title_edited', data: { from: 'Sticker design', to: 'New title' } },
      { type: 'priority_changed', data: { from: 'medium', to: 'high' } },
      { type: 'due_date_changed', data: { from: null, to: '2026-12-30' } },
    ]);
  });

  it('writes nothing when no field changed', async () => {
    const { service, repo } = makeFakes();
    await service.update({ id: TASK_ID, title: 'Sticker design', priority: 'medium' }, 'u2');
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('records description_edited without the content', async () => {
    const { service, repo } = makeFakes();
    await service.update({ id: TASK_ID, description: doc(para('hi')) }, 'u2');
    expect(repo.update.mock.calls[0]![2]).toEqual([{ type: 'description_edited', data: {} }]);
  });

  it('records an assignment change', async () => {
    const { service, repo } = makeFakes();
    await service.update({ id: TASK_ID, assigneeId: 'u9' }, 'u2');
    expect(repo.update.mock.calls[0]![2]).toEqual([
      { type: 'assigned', data: { from: null, to: 'u9' } },
    ]);
  });

  it('rejects an archived task', async () => {
    const { service, repo } = makeFakes();
    repo.findRowById.mockResolvedValue(row({ archivedAt: new Date() }));
    await rejectsWith(service.update({ id: TASK_ID, title: 'x' }, 'u2'), ErrorCodes.task.ARCHIVED);
  });

  it('rejects a missing task', async () => {
    const { service, repo } = makeFakes();
    repo.findRowById.mockResolvedValue(undefined);
    await rejectsWith(service.update({ id: TASK_ID, title: 'x' }, 'u2'), ErrorCodes.task.NOT_FOUND);
  });
});

describe('TasksService.move', () => {
  const col = (...ids: string[]) => ids.map((id) => ({ id }));

  it('sets completedAt when entering done and writes status_changed', async () => {
    const { service, repo } = makeFakes();
    repo.findColumnIds.mockImplementation(async (status: string) =>
      status === 'done' ? col('z') : col(TASK_ID, 'y'),
    );
    await service.move({ id: TASK_ID, status: 'done', beforeId: 'z' }, 'u1');
    const [, patch, positions, history] = repo.move.mock.calls[0]!;
    expect(patch.status).toBe('done');
    expect(patch.completedAt).toBeInstanceOf(Date);
    expect(positions).toEqual([
      { id: TASK_ID, position: 0 },
      { id: 'z', position: 1 },
      { id: 'y', position: 0 },
    ]);
    expect(history).toEqual([{ type: 'status_changed', data: { from: 'todo', to: 'done' } }]);
  });

  it('clears completedAt when leaving done', async () => {
    const { service, repo } = makeFakes();
    repo.findRowById.mockResolvedValue(row({ status: 'done', completedAt: new Date() }));
    repo.findColumnIds.mockResolvedValue([]);
    await service.move({ id: TASK_ID, status: 'in_progress' }, 'u1');
    expect(repo.move.mock.calls[0]![1].completedAt).toBeNull();
  });

  it('is a no-op when dropped right before the task that already follows it', async () => {
    const { service, repo } = makeFakes();
    repo.findColumnIds.mockResolvedValue(col('a', TASK_ID, 'c'));
    await service.move({ id: TASK_ID, status: 'todo', beforeId: 'c' }, 'u1');
    expect(repo.move).not.toHaveBeenCalled();
  });

  it('reorders inside the column without a history row', async () => {
    const { service, repo } = makeFakes();
    repo.findColumnIds.mockResolvedValue(col('a', TASK_ID, 'c'));
    await service.move({ id: TASK_ID, status: 'todo', beforeId: 'a' }, 'u1');
    const [, , positions, history] = repo.move.mock.calls[0]!;
    expect(positions).toEqual([
      { id: TASK_ID, position: 0 },
      { id: 'a', position: 1 },
      { id: 'c', position: 2 },
    ]);
    expect(history).toEqual([]);
  });

  it('moves to the end of the whole column when beforeId is omitted', async () => {
    const { service, repo } = makeFakes();
    repo.findColumnIds.mockResolvedValue(col('a', TASK_ID, 'c'));
    await service.move({ id: TASK_ID, status: 'todo' }, 'u1');
    expect(repo.move.mock.calls[0]![2]).toEqual([
      { id: 'a', position: 0 },
      { id: 'c', position: 1 },
      { id: TASK_ID, position: 2 },
    ]);
  });

  it('resolves beforeId against the full column, not a filtered view', async () => {
    const { service, repo } = makeFakes();
    repo.findColumnIds.mockResolvedValue(col('p', 'q', 'r', 's', TASK_ID));
    await service.move({ id: TASK_ID, status: 'todo', beforeId: 's' }, 'u1');
    expect(repo.move.mock.calls[0]![2]).toEqual([
      { id: 'p', position: 0 },
      { id: 'q', position: 1 },
      { id: 'r', position: 2 },
      { id: TASK_ID, position: 3 },
      { id: 's', position: 4 },
    ]);
  });

  it('falls back to the end when beforeId is not in the destination column', async () => {
    const { service, repo } = makeFakes();
    repo.findColumnIds.mockResolvedValue(col('a', 'b'));
    repo.findRowById.mockResolvedValue(row({ status: 'in_review' }));
    await service.move({ id: TASK_ID, status: 'todo', beforeId: 'ghost' }, 'u1');
    expect(repo.move.mock.calls[0]![2][2]).toEqual({ id: TASK_ID, position: 2 });
  });

  it('rejects an archived task', async () => {
    const { service, repo } = makeFakes();
    repo.findRowById.mockResolvedValue(row({ archivedAt: new Date() }));
    await rejectsWith(
      service.move({ id: TASK_ID, status: 'done' }, 'u1'),
      ErrorCodes.task.ARCHIVED,
    );
  });
});

describe('TasksService archiving', () => {
  it('archive writes an archived/manual history row', async () => {
    const { service, repo } = makeFakes();
    await service.archive(TASK_ID, 'u1');
    expect(repo.archive).toHaveBeenCalledWith(TASK_ID, 'u1', {
      type: 'archived',
      data: { reason: 'manual' },
    });
  });

  it('rejects archiving an already archived task', async () => {
    const { service, repo } = makeFakes();
    repo.findRowById.mockResolvedValue(row({ archivedAt: new Date() }));
    await rejectsWith(service.archive(TASK_ID, 'u1'), ErrorCodes.task.ARCHIVED);
  });

  it('unarchive writes an unarchived row', async () => {
    const { service, repo } = makeFakes();
    repo.findRowById.mockResolvedValue(row({ archivedAt: new Date() }));
    await service.unarchive(TASK_ID, 'u1');
    expect(repo.unarchive).toHaveBeenCalledWith(TASK_ID, 'u1', { type: 'unarchived', data: {} });
  });

  it('unarchive is rejected when the subject event is cancelled', async () => {
    const { service, repo, events } = makeFakes();
    repo.findRowById.mockResolvedValue(
      row({ archivedAt: new Date(), subjectType: 'event', subjectId: EVENT_ID }),
    );
    events.findTaskSubject.mockResolvedValue({
      clientName: 'C',
      eventDate: null,
      quoteCancelled: true,
    });
    await rejectsWith(service.unarchive(TASK_ID, 'u1'), ErrorCodes.task.CANNOT_UNARCHIVE);
  });

  it('unarchive is rejected when the subject cannot be resolved', async () => {
    const { service, repo, events } = makeFakes();
    repo.findRowById.mockResolvedValue(
      row({ archivedAt: new Date(), subjectType: 'event', subjectId: EVENT_ID }),
    );
    events.findTaskSubject.mockResolvedValue(undefined);
    await rejectsWith(service.unarchive(TASK_ID, 'u1'), ErrorCodes.task.CANNOT_UNARCHIVE);
  });

  it('archiveBySubject archives the active tasks with reason subject_cancelled', async () => {
    const { service, repo } = makeFakes();
    repo.findActiveIdsBySubject.mockResolvedValue([TASK_ID, 'other']);
    await service.archiveBySubject('event', EVENT_ID, 'u1');
    expect(repo.archiveMany).toHaveBeenCalledWith([TASK_ID, 'other'], 'u1', {
      type: 'archived',
      data: { reason: 'subject_cancelled' },
    });
  });

  it('archiveBySubject does nothing when there are no active tasks', async () => {
    const { service, repo } = makeFakes();
    await service.archiveBySubject('event', EVENT_ID, 'u1');
    expect(repo.archiveMany).not.toHaveBeenCalled();
  });
});

describe('TasksService comments', () => {
  const body = doc(para('hello'));

  it('addComment writes comment_added and syncs attachments', async () => {
    const { service, repo } = makeFakes();
    await service.addComment({ taskId: TASK_ID, body }, 'u1');
    expect(repo.insertComment).toHaveBeenCalledWith(TASK_ID, body, 'u1');
    expect(repo.syncAttachments).toHaveBeenCalledWith(TASK_ID);
  });

  it('editComment is forbidden for a non-author without delete permission', async () => {
    const { service } = makeFakes();
    await rejectsWith(
      service.editComment({ commentId: COMMENT_ID, body }, { id: 'u2', canDeleteAny: false }),
      ErrorCodes.task.COMMENT_FORBIDDEN,
    );
  });

  it('editComment by a non-author with delete permission records them as the editor', async () => {
    const { service, repo } = makeFakes();
    await service.editComment({ commentId: COMMENT_ID, body }, { id: 'u2', canDeleteAny: true });
    expect(repo.updateComment).toHaveBeenCalledWith(COMMENT_ID, body, 'u2');
  });

  it('editComment by the author records editor and writes comment_edited', async () => {
    const { service, repo } = makeFakes();
    await service.editComment({ commentId: COMMENT_ID, body }, { id: 'u1', canDeleteAny: false });
    expect(repo.updateComment).toHaveBeenCalledWith(COMMENT_ID, body, 'u1');
  });

  it('deleteComment is forbidden for a non-author without delete permission', async () => {
    const { service } = makeFakes();
    await rejectsWith(
      service.deleteComment(COMMENT_ID, { id: 'u2', canDeleteAny: false }),
      ErrorCodes.task.COMMENT_FORBIDDEN,
    );
  });

  it('deleteComment succeeds for a user with canDeleteAny', async () => {
    const { service, repo } = makeFakes();
    await service.deleteComment(COMMENT_ID, { id: 'u2', canDeleteAny: true });
    expect(repo.deleteComment).toHaveBeenCalledWith(COMMENT_ID, 'u2');
  });

  it('comments are still allowed on an archived task', async () => {
    const { service, repo } = makeFakes();
    repo.findRowById.mockResolvedValue(row({ archivedAt: new Date() }));
    await expect(service.addComment({ taskId: TASK_ID, body }, 'u1')).resolves.toBeDefined();
  });
});

describe('TasksService.remove', () => {
  it('deletes the stored files of the task attachments', async () => {
    const { service, repo, storage } = makeFakes();
    repo.findAttachments.mockResolvedValue([
      { url: `${ORIGIN}/a.png`, storageKey: 'tasks/a.png' },
      { url: `${ORIGIN}/b.png`, storageKey: 'tasks/b.png' },
    ]);
    await service.remove(TASK_ID);
    expect(repo.deleteById).toHaveBeenCalledWith(TASK_ID);
    expect(storage.delete).toHaveBeenCalledTimes(2);
  });

  it('keeps files that a document of another task still references', async () => {
    const { service, repo, storage } = makeFakes();
    repo.findAttachments.mockResolvedValue([
      { url: `${ORIGIN}/a.png`, storageKey: 'tasks/a.png' },
      { url: `${ORIGIN}/b.png`, storageKey: 'tasks/b.png' },
    ]);
    repo.findReferencedElsewhere.mockResolvedValue(new Set([`${ORIGIN}/a.png`]));
    await service.remove(TASK_ID);
    expect(repo.findReferencedElsewhere).toHaveBeenCalledWith(
      [`${ORIGIN}/a.png`, `${ORIGIN}/b.png`],
      TASK_ID,
    );
    expect(storage.delete).toHaveBeenCalledTimes(1);
    expect(storage.delete).toHaveBeenCalledWith('tasks/b.png');
  });
});

describe('TasksService.uploadImage', () => {
  const file = { buffer: Buffer.from('x'), mimetype: 'image/png', size: 1 };

  it('stores every upload as an unlinked draft, never tied to a task', async () => {
    const { service, repo, storage } = makeFakes();
    const { url } = await service.uploadImage(file, 'u1');
    const key = storage.upload.mock.calls[0]![0].key as string;
    expect(key).toMatch(/^tasks\/draft\/.+\.png$/);
    expect(url).toBe(`${ORIGIN}/${key}`);
    expect(repo.insertAttachment).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: null, storageKey: key, uploadedById: 'u1', size: 1 }),
    );
  });
});

describe('TasksService.assignees', () => {
  it('returns the users a task can be assigned to', async () => {
    const { service } = makeFakes();
    expect(await service.assignees()).toEqual({ items: [{ id: 'u1', name: 'Ana', image: null }] });
  });
});

describe('TasksService.config', () => {
  it('exposes the image prefix with a single trailing slash', () => {
    const { service } = makeFakes();
    expect(service.config()).toEqual({ imagePrefix: `${ORIGIN}/` });
  });
});

describe('TasksService.get timeline', () => {
  it('includes history entries and comments when the viewer may see history', async () => {
    const { service } = makeFakes();
    const { timeline } = await service.get(TASK_ID, { canViewHistory: true });
    expect(timeline.map((e) => e.kind).sort()).toEqual(['comment', 'history']);
  });

  it('leaves history entries out when the viewer may not see history', async () => {
    const { service } = makeFakes();
    const { timeline } = await service.get(TASK_ID, { canViewHistory: false });
    expect(timeline.map((e) => e.kind)).toEqual(['comment']);
  });
});
