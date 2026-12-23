import type { EventsRepository } from '../events/events.repository';

// The only place that knows which entities a task can be linked to. Adding a subject type
// means adding one entry here; the rest of the module works on `subjectType`/`subjectId`.
export const SUBJECT_TYPES = ['event'] as const;
export type SubjectType = (typeof SUBJECT_TYPES)[number];

export interface SubjectDeps {
  events: Pick<EventsRepository, 'findTaskSubject'>;
}

export interface ResolvedSubject {
  label: string;
  // A cancelled subject is final: its tasks are archived and cannot be unarchived.
  cancelled: boolean;
}

export const isSubjectType = (value: string): value is SubjectType =>
  (SUBJECT_TYPES as readonly string[]).includes(value);

export async function resolveSubject(
  type: string,
  id: string,
  deps: SubjectDeps,
): Promise<ResolvedSubject | null> {
  if (!isSubjectType(type)) return null;
  const event = await deps.events.findTaskSubject(id);
  if (!event) return null;
  return {
    label: event.eventDate ? `${event.clientName} · ${event.eventDate}` : event.clientName,
    cancelled: event.quoteCancelled,
  };
}

// Display labels keyed by `type:id` for a batch of subjects; unresolvable ones are omitted.
export async function resolveSubjectLabels(
  subjects: { type: string; id: string }[],
  deps: SubjectDeps,
): Promise<Map<string, string>> {
  const distinct = [...new Map(subjects.map((s) => [`${s.type}:${s.id}`, s])).entries()];
  const labels = new Map<string, string>();
  await Promise.all(
    distinct.map(async ([key, s]) => {
      const resolved = await resolveSubject(s.type, s.id, deps);
      if (resolved) labels.set(key, resolved.label);
    }),
  );
  return labels;
}
