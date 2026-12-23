import { describe, expect, it } from 'vitest';
import { describeHistoryEntry } from './timeline.helpers';

const deps = {
  t: (key: string, values?: Record<string, string>) =>
    `${key}${values ? JSON.stringify(values) : ''}`,
  userName: (id: string | null) => (id ? `user:${id}` : 'none'),
  formatDate: (d: string) => `date:${d}`,
};
const entry = (type: string, data: Record<string, unknown> = {}) => ({
  type,
  data,
  actor: { name: 'Ana' },
});

describe('describeHistoryEntry', () => {
  it('created', () => {
    expect(describeHistoryEntry(entry('created', { title: 'x' }), deps)).toBe(
      'history.created{"actor":"Ana"}',
    );
  });

  it('status_changed translates both statuses', () => {
    expect(describeHistoryEntry(entry('status_changed', { from: 'todo', to: 'done' }), deps)).toBe(
      'history.status_changed{"actor":"Ana","from":"status.todo","to":"status.done"}',
    );
  });

  it('assigned resolves user names and handles unassignment', () => {
    expect(describeHistoryEntry(entry('assigned', { from: null, to: 'u9' }), deps)).toBe(
      'history.assigned{"actor":"Ana","from":"none","to":"user:u9"}',
    );
  });

  it('due_date_changed formats dates and shows none for a cleared date', () => {
    expect(
      describeHistoryEntry(entry('due_date_changed', { from: null, to: '2026-12-30' }), deps),
    ).toBe('history.due_date_changed{"actor":"Ana","from":"history.none","to":"date:2026-12-30"}');
  });

  it('priority_changed translates priorities', () => {
    expect(describeHistoryEntry(entry('priority_changed', { from: 'low', to: 'high' }), deps)).toBe(
      'history.priority_changed{"actor":"Ana","from":"priority.low","to":"priority.high"}',
    );
  });

  it('title_edited keeps the raw titles', () => {
    expect(describeHistoryEntry(entry('title_edited', { from: 'A', to: 'B' }), deps)).toBe(
      'history.title_edited{"actor":"Ana","from":"A","to":"B"}',
    );
  });

  it.each([
    'description_edited',
    'comment_added',
    'comment_edited',
    'comment_deleted',
    'unarchived',
  ])('%s only needs the actor', (type) => {
    expect(describeHistoryEntry(entry(type), deps)).toBe(`history.${type}{"actor":"Ana"}`);
  });

  it('archived manually names the actor; archived by cancellation does not', () => {
    expect(describeHistoryEntry(entry('archived', { reason: 'manual' }), deps)).toBe(
      'history.archived{"actor":"Ana"}',
    );
    expect(describeHistoryEntry(entry('archived', { reason: 'subject_cancelled' }), deps)).toBe(
      'history.archived_subject_cancelled',
    );
  });

  it('falls back to someone when the actor is unknown', () => {
    expect(describeHistoryEntry({ type: 'created', data: {}, actor: { name: null } }, deps)).toBe(
      'history.created{"actor":"history.someone"}',
    );
  });
});
