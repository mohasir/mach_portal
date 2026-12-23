import { describe, expect, it } from 'vitest';
import { planAttachmentSync } from './tasks.attachments';

const TASK = 'task-1';
const NOW = new Date('2026-12-22T12:00:00Z');
const STALE_BEFORE = new Date('2026-12-21T12:00:00Z');
const FRESH = new Date('2026-12-22T11:00:00Z');
const OLD = new Date('2026-12-20T12:00:00Z');

const att = (id: string, taskId: string | null, createdAt: Date = FRESH) => ({
  id,
  taskId,
  createdAt,
  url: `https://cdn.example/${id}.png`,
  storageKey: `tasks/${id}.png`,
});
const url = (id: string) => `https://cdn.example/${id}.png`;
const opts = (referencedElsewhere: string[] = []) => ({
  staleBefore: STALE_BEFORE,
  referencedElsewhere: new Set(referencedElsewhere),
});

describe('planAttachmentSync', () => {
  it('deletes attachments of the task whose url is no longer referenced', () => {
    const plan = planAttachmentSync(TASK, [url('a')], [att('a', TASK), att('b', TASK)], opts());
    expect(plan.deleteIds).toEqual(['b']);
    expect(plan.deleteKeys).toEqual(['tasks/b.png']);
    expect(plan.linkIds).toEqual([]);
  });

  it('links unlinked uploads that are now referenced', () => {
    const plan = planAttachmentSync(TASK, [url('a')], [att('a', null)], opts());
    expect(plan.linkIds).toEqual(['a']);
    expect(plan.deleteIds).toEqual([]);
  });

  it('leaves fresh unreferenced drafts and other tasks attachments alone', () => {
    const plan = planAttachmentSync(TASK, [], [att('a', null), att('b', 'task-2', OLD)], opts());
    expect(plan).toEqual({ linkIds: [], deleteIds: [], deleteKeys: [] });
  });

  it('deletes drafts that were never referenced once they are stale', () => {
    const plan = planAttachmentSync(TASK, [], [att('a', null, OLD)], opts());
    expect(plan.deleteIds).toEqual(['a']);
    expect(plan.deleteKeys).toEqual(['tasks/a.png']);
  });

  it('links a stale draft that is referenced instead of deleting it', () => {
    const plan = planAttachmentSync(TASK, [url('a')], [att('a', null, OLD)], opts());
    expect(plan.linkIds).toEqual(['a']);
    expect(plan.deleteIds).toEqual([]);
  });

  it('keeps row and file when another task document still references the url', () => {
    const plan = planAttachmentSync(
      TASK,
      [],
      [att('a', TASK), att('b', null, OLD)],
      opts([url('a'), url('b')]),
    );
    expect(plan).toEqual({ linkIds: [], deleteIds: [], deleteKeys: [] });
  });
});

// `NOW` documents the reference instant the fixture dates are relative to.
void NOW;
