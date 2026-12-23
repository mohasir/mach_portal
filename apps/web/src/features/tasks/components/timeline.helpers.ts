export interface HistoryDescribeDeps {
  t: (key: string, values?: Record<string, string>) => string;
  userName: (id: string | null) => string;
  formatDate: (date: string) => string;
}

interface HistoryLike {
  type: string;
  data?: unknown;
  actor: { name: string | null };
}

export function describeHistoryEntry(entry: HistoryLike, deps: HistoryDescribeDeps): string {
  const { t, userName, formatDate } = deps;
  const data = (entry.data ?? {}) as Record<string, string | null | undefined>;
  const actor = entry.actor.name ?? t('history.someone');
  const date = (v: string | null | undefined) => (v ? formatDate(v) : t('history.none'));

  switch (entry.type) {
    case 'status_changed':
      return t('history.status_changed', {
        actor,
        from: t(`status.${data.from}`),
        to: t(`status.${data.to}`),
      });
    case 'assigned':
      return t('history.assigned', {
        actor,
        from: userName(data.from ?? null),
        to: userName(data.to ?? null),
      });
    case 'due_date_changed':
      return t('history.due_date_changed', { actor, from: date(data.from), to: date(data.to) });
    case 'priority_changed':
      return t('history.priority_changed', {
        actor,
        from: t(`priority.${data.from}`),
        to: t(`priority.${data.to}`),
      });
    case 'title_edited':
      return t('history.title_edited', { actor, from: data.from ?? '', to: data.to ?? '' });
    case 'archived':
      return data.reason === 'subject_cancelled'
        ? t('history.archived_subject_cancelled')
        : t('history.archived', { actor });
    default:
      return t(`history.${entry.type}`, { actor });
  }
}
