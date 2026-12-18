export type ApplicationRecord = {
  id: string; title: string; company: string; status: string;
  firstAttemptAt: string; updatedAt: string; submittedAt?: string;
};

export function isApplicationRecord(value: unknown): value is ApplicationRecord {
  if (!value || typeof value !== 'object') return false;
  const entry = value as ApplicationRecord;
  return [entry.id, entry.title, entry.company, entry.status].every((field) => typeof field === 'string' && field.length > 0) &&
    [entry.firstAttemptAt, entry.updatedAt].every((date) => typeof date === 'string' && Number.isFinite(Date.parse(date))) &&
    (entry.submittedAt === undefined || typeof entry.submittedAt === 'string' && Number.isFinite(Date.parse(entry.submittedAt)));
}

export function mergeApplication(previous: ApplicationRecord | undefined, next: ApplicationRecord): ApplicationRecord {
  if (!previous) return next;
  const latest = previous.updatedAt > next.updatedAt ? previous : next;
  const confirmed = [previous.submittedAt, next.submittedAt].filter((date): date is string => Boolean(date)).sort()[0];
  return {
    ...latest, firstAttemptAt: [previous.firstAttemptAt, next.firstAttemptAt].sort()[0],
    status: confirmed ? 'Submitted' : latest.status, submittedAt: confirmed,
  };
}
