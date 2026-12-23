import { describe, expect, it } from 'vitest';
import { collectImageUrls, createTaskSchema, moveTaskSchema, taskDocSchema } from '@repo/schemas';

const text = (t: string, marks: unknown[] = []) => ({ type: 'text', text: t, marks });
const para = (...content: unknown[]) => ({ type: 'paragraph', content });

describe('taskDocSchema', () => {
  it('accepts paragraphs, marks, lists, task lists and images', () => {
    const doc = {
      type: 'doc',
      content: [
        para(text('hi', [{ type: 'bold' }, { type: 'link', attrs: { href: 'https://a.com' } }])),
        { type: 'bulletList', content: [{ type: 'listItem', content: [para(text('x'))] }] },
        {
          type: 'taskList',
          content: [{ type: 'taskItem', attrs: { checked: false }, content: [para(text('t'))] }],
        },
        { type: 'image', attrs: { src: 'https://cdn.example/tasks/1/a.png' } },
      ],
    };
    expect(taskDocSchema.safeParse(doc).success).toBe(true);
  });

  it('rejects an unknown node type', () => {
    expect(taskDocSchema.safeParse({ type: 'doc', content: [{ type: 'iframe' }] }).success).toBe(
      false,
    );
  });

  it('rejects a root that is not a doc', () => {
    expect(taskDocSchema.safeParse({ type: 'paragraph', content: [] }).success).toBe(false);
  });

  it('rejects an image without a string src', () => {
    expect(
      taskDocSchema.safeParse({ type: 'doc', content: [{ type: 'image', attrs: {} }] }).success,
    ).toBe(false);
  });

  it('rejects a link mark with a javascript: href', () => {
    const doc = {
      type: 'doc',
      content: [para(text('x', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]))],
    };
    expect(taskDocSchema.safeParse(doc).success).toBe(false);
  });
});

describe('collectImageUrls', () => {
  it('returns every image src, including nested ones', () => {
    const doc = taskDocSchema.parse({
      type: 'doc',
      content: [
        { type: 'image', attrs: { src: 'https://cdn.example/a.png' } },
        {
          type: 'blockquote',
          content: [{ type: 'image', attrs: { src: 'https://cdn.example/b.png' } }],
        },
      ],
    });
    expect(collectImageUrls(doc)).toEqual([
      'https://cdn.example/a.png',
      'https://cdn.example/b.png',
    ]);
  });
});

describe('createTaskSchema', () => {
  const base = { title: 'Sticker design' };

  it('accepts no subject', () => {
    expect(createTaskSchema.safeParse(base).success).toBe(true);
  });

  it('accepts subjectType and subjectId together', () => {
    const r = createTaskSchema.safeParse({
      ...base,
      subjectType: 'event',
      subjectId: '00000000-0000-4000-8000-000000000001',
    });
    expect(r.success).toBe(true);
  });

  it('rejects subjectType without subjectId', () => {
    expect(createTaskSchema.safeParse({ ...base, subjectType: 'event' }).success).toBe(false);
  });

  it('defaults priority to medium', () => {
    expect(createTaskSchema.parse(base).priority).toBe('medium');
  });
});

describe('moveTaskSchema', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  it('accepts a move without beforeId (end of column) and with null', () => {
    expect(moveTaskSchema.safeParse({ id, status: 'todo' }).success).toBe(true);
    expect(moveTaskSchema.safeParse({ id, status: 'todo', beforeId: null }).success).toBe(true);
  });
  it('accepts a uuid beforeId', () => {
    expect(
      moveTaskSchema.safeParse({
        id,
        status: 'todo',
        beforeId: '00000000-0000-4000-8000-000000000002',
      }).success,
    ).toBe(true);
  });
  it('rejects a beforeId that is not a uuid', () => {
    expect(moveTaskSchema.safeParse({ id, status: 'todo', beforeId: 'x' }).success).toBe(false);
  });
  it('rejects an unknown status', () => {
    expect(moveTaskSchema.safeParse({ id, status: 'blocked' }).success).toBe(false);
  });
});
