import { describe, expect, it, vi } from 'vitest';
import { isSubjectType, resolveSubject, resolveSubjectLabels } from './tasks.subjects';

const EVENT_ID = '00000000-0000-4000-8000-000000000001';

const deps = (row: unknown) => ({
  events: { findTaskSubject: vi.fn().mockResolvedValue(row) },
});

describe('resolveSubject', () => {
  it('returns null for an unknown type without touching the repositories', async () => {
    const d = deps(undefined);
    expect(await resolveSubject('project', EVENT_ID, d)).toBeNull();
    expect(d.events.findTaskSubject).not.toHaveBeenCalled();
  });

  it('returns null when the event does not exist', async () => {
    expect(await resolveSubject('event', EVENT_ID, deps(undefined))).toBeNull();
  });

  it('labels an event with its client and date and reports cancellation', async () => {
    const d = deps({ clientName: 'Cliente Uno', eventDate: '2026-10-20', quoteCancelled: true });
    expect(await resolveSubject('event', EVENT_ID, d)).toEqual({
      label: 'Cliente Uno · 2026-10-20',
      cancelled: true,
    });
  });
});

describe('isSubjectType', () => {
  it('accepts event only', () => {
    expect(isSubjectType('event')).toBe(true);
    expect(isSubjectType('project')).toBe(false);
  });
});

describe('resolveSubjectLabels', () => {
  it('resolves each distinct subject once and keys the result by type:id', async () => {
    const d = deps({ clientName: 'Cliente Uno', eventDate: null, quoteCancelled: false });
    const labels = await resolveSubjectLabels(
      [
        { type: 'event', id: EVENT_ID },
        { type: 'event', id: EVENT_ID },
        { type: 'project', id: EVENT_ID },
      ],
      d,
    );
    expect(d.events.findTaskSubject).toHaveBeenCalledTimes(1);
    expect(labels.get(`event:${EVENT_ID}`)).toBe('Cliente Uno');
    expect(labels.has(`project:${EVENT_ID}`)).toBe(false);
  });
});
