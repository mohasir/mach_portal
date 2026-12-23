import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { TaskDoc } from '@repo/schemas';
import * as schema from '../../db/schema';
import type { Database } from '../../db';
import type { StorageProvider } from '../../lib/storage';
import { TasksRepository } from './tasks.repository';
import { TasksService } from './tasks.service';

// Runs against a real Postgres that already has the schema (`db:push`); skipped when
// TEST_DATABASE_URL is not set so the regular suite needs no database.
const url = process.env['TEST_DATABASE_URL'];
const ORIGIN = 'https://cdn.test';

describe.skipIf(!url)('tasks (integration)', () => {
  const client = postgres(url ?? 'postgres://unused');
  const db = drizzle(client, { schema }) as unknown as Database;
  const repo = new TasksRepository(db);
  const storage = {
    upload: vi.fn(async ({ key }: { key: string }) => ({ key, url: `${ORIGIN}/${key}` })),
    delete: vi.fn(async () => undefined),
  };
  const events = {
    findTaskSubject: vi.fn(async () => ({
      clientName: 'C',
      eventDate: null,
      quoteCancelled: false,
    })),
  };
  const service = new TasksService(repo, storage as unknown as StorageProvider, { events }, ORIGIN);

  const userId = `it-${randomUUID()}`;
  const subjectId = randomUUID();
  const createdTaskIds: string[] = [];

  const doc = (...images: string[]): TaskDoc => ({
    type: 'doc',
    content: images.map((src) => ({ type: 'image', attrs: { src } })),
  });
  const make = async (title: string, extra: Record<string, unknown> = {}) => {
    const task = await service.create({ title, priority: 'medium', ...extra } as never, userId);
    createdTaskIds.push(task.id);
    return task;
  };
  const board = async (filters: Record<string, unknown> = {}) =>
    (await service.board({ subjectType: 'event', subjectId, ...filters })).items;
  const todoOrder = async () =>
    (await board()).filter((t) => t.status === 'todo').map((t) => t.title);
  const draft = async () => {
    const { url: imageUrl } = await service.uploadImage(
      { buffer: Buffer.from('x'), mimetype: 'image/png', size: 1 },
      userId,
    );
    return imageUrl;
  };

  beforeAll(async () => {
    await db.insert(schema.user).values({
      id: userId,
      name: 'Integration',
      email: `${userId}@example.test`,
    });
  });

  afterAll(async () => {
    await db.delete(schema.taskAttachments).where(eq(schema.taskAttachments.uploadedById, userId));
    if (createdTaskIds.length) {
      await db.delete(schema.tasks).where(inArray(schema.tasks.id, createdTaskIds));
    }
    await db.delete(schema.user).where(eq(schema.user.id, userId));
    await client.end();
  });

  it('rejects a subject type without a subject id at the database level', async () => {
    await expect(
      db.insert(schema.tasks).values({ title: 'bad', subjectType: 'event', createdById: userId }),
    ).rejects.toThrow();
  });

  it('appends new tasks to the end of their column', async () => {
    for (const title of ['A', 'B', 'C', 'D', 'E']) {
      await make(title, { subjectType: 'event', subjectId });
    }
    expect(await todoOrder()).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('moves a task before another using beforeId, and to the end without one', async () => {
    const byTitle = async (title: string) => (await board()).find((t) => t.title === title)!;
    await service.move(
      { id: (await byTitle('E')).id, status: 'todo', beforeId: (await byTitle('C')).id },
      userId,
    );
    expect(await todoOrder()).toEqual(['A', 'B', 'E', 'C', 'D']);
    await service.move({ id: (await byTitle('A')).id, status: 'todo' }, userId);
    expect(await todoOrder()).toEqual(['B', 'E', 'C', 'D', 'A']);
  });

  it('reorders correctly from a filtered view (other tasks sit in between)', async () => {
    const other = await make('Other-event task');
    const all = await service.board({});
    // `Other-event task` has no subject, so it lives in the same todo column but not in the filter.
    expect(all.items.some((t) => t.id === other.id)).toBe(true);
    const filtered = await board();
    const last = filtered.filter((t) => t.status === 'todo').at(-1)!;
    const first = filtered.filter((t) => t.status === 'todo')[0]!;
    await service.move({ id: first.id, status: 'todo', beforeId: null }, userId);
    const after = (await board()).filter((t) => t.status === 'todo');
    expect(after.at(-1)!.id).toBe(first.id);
    expect(after.some((t) => t.id === last.id)).toBe(true);
    const full = (await service.board({})).items.filter((t) => t.status === 'todo');
    expect(full.at(-1)!.id).toBe(first.id);
  });

  it('sets completedAt on done and clears it when leaving, with status history', async () => {
    const task = await make('Finish me');
    const done = await service.move({ id: task.id, status: 'done' }, userId);
    expect(done.completedAt).not.toBeNull();
    const back = await service.move({ id: task.id, status: 'in_progress' }, userId);
    expect(back.completedAt).toBeNull();
    const { timeline } = await service.get(task.id, { canViewHistory: true });
    expect(
      timeline.filter((e) => e.kind === 'history' && e.type === 'status_changed'),
    ).toHaveLength(2);
  });

  it('keeps an unsaved pasted image when someone else comments, and links it on save', async () => {
    const task = await make('With image');
    const pasted = await draft();
    await service.addComment(
      { taskId: task.id, body: { type: 'doc', content: [{ type: 'paragraph' }] } },
      userId,
    );
    expect(storage.delete).not.toHaveBeenCalled();
    const rows = await db
      .select()
      .from(schema.taskAttachments)
      .where(eq(schema.taskAttachments.url, pasted));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.taskId).toBeNull();

    await service.update({ id: task.id, description: doc(pasted) }, userId);
    const linked = await db
      .select()
      .from(schema.taskAttachments)
      .where(eq(schema.taskAttachments.url, pasted));
    expect(linked[0]!.taskId).toBe(task.id);

    await service.update({ id: task.id, description: doc() }, userId);
    expect(storage.delete).toHaveBeenCalledWith(rows[0]!.storageKey);
    expect(
      await db.select().from(schema.taskAttachments).where(eq(schema.taskAttachments.url, pasted)),
    ).toHaveLength(0);
  });

  it('deletes drafts nobody referenced once they are older than a day', async () => {
    const task = await make('Cleanup host');
    const stale = await draft();
    await db
      .update(schema.taskAttachments)
      .set({ createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000) })
      .where(eq(schema.taskAttachments.url, stale));
    storage.delete.mockClear();
    await service.addComment(
      { taskId: task.id, body: { type: 'doc', content: [{ type: 'paragraph' }] } },
      userId,
    );
    expect(
      await db.select().from(schema.taskAttachments).where(eq(schema.taskAttachments.url, stale)),
    ).toHaveLength(0);
    expect(storage.delete).toHaveBeenCalledTimes(1);
  });

  it('keeps a shared image when it is removed from, or the task that owns it is deleted', async () => {
    const owner = await make('Owner');
    const copy = await make('Copy');
    const shared = await draft();
    await service.update({ id: owner.id, description: doc(shared) }, userId);
    await service.update({ id: copy.id, description: doc(shared) }, userId);
    storage.delete.mockClear();

    await service.update({ id: owner.id, description: doc() }, userId);
    expect(storage.delete).not.toHaveBeenCalled();
    expect(
      await db.select().from(schema.taskAttachments).where(eq(schema.taskAttachments.url, shared)),
    ).toHaveLength(1);

    await service.update({ id: owner.id, description: doc(shared) }, userId);
    await service.remove(owner.id);
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it('archiveBySubject archives only active tasks of the subject and logs the reason', async () => {
    const subject = randomUUID();
    const a = await make('Arch A', { subjectType: 'event', subjectId: subject });
    const b = await make('Arch B', { subjectType: 'event', subjectId: subject });
    await service.archive(b.id, userId);
    await service.archiveBySubject('event', subject, userId);
    const { task: archivedA, timeline } = await service.get(a.id, { canViewHistory: true });
    expect(archivedA.isArchived).toBe(true);
    expect(
      timeline.some(
        (e) =>
          e.kind === 'history' &&
          e.type === 'archived' &&
          (e.data as { reason: string }).reason === 'subject_cancelled',
      ),
    ).toBe(true);
    const { timeline: bTimeline } = await service.get(b.id, { canViewHistory: true });
    expect(bTimeline.filter((e) => e.kind === 'history' && e.type === 'archived')).toHaveLength(1);
  });
});
