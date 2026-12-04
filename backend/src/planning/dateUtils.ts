import type { ExtractedFact } from '../contracts';

export interface OperationWindow {
  startDate: string;
  days: number;
}

export function getOperationWindow(facts: ExtractedFact[]): OperationWindow {
  const dateFacts = facts
    .filter(f => f.type === 'operation_dates' && !f.isStale && !f.isConflicting)
    .sort((a, b) => dateValue(a.date) - dateValue(b.date));

  const data = (dateFacts.at(-1)?.data || {}) as Record<string, unknown>;
  const startDate = typeof data.startDate === 'string' ? data.startDate : '';
  const explicitDays = Number(data.days);
  if (Number.isFinite(explicitDays) && explicitDays > 0) {
    return { startDate: startDate || new Date().toISOString().slice(0, 10), days: Math.floor(explicitDays) };
  }

  const endDate = typeof data.endDate === 'string' ? data.endDate : '';
  const start = Date.parse(startDate);
  const end = Date.parse(endDate);
  if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
    return { startDate, days: Math.floor((end - start) / 86_400_000) + 1 };
  }

  return { startDate, days: 0 };
}

export function dateForDay(startDate: string, dayIndex: number): string {
  const start = Date.parse(startDate);
  if (!Number.isFinite(start)) return '';
  const date = new Date(start);
  date.setUTCDate(date.getUTCDate() + dayIndex);
  return date.toISOString().slice(0, 10);
}

function dateValue(value: string): number {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
