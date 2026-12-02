// Helpers for due dates. Due dates are stored as plain calendar days
// ("YYYY-MM-DD") in local time, so they never shift with time zones.

export type DueState = 'overdue' | 'today' | 'soon' | 'later';

const pad = (n: number) => String(n).padStart(2, '0');

/** Today's date as "YYYY-MM-DD" in local time. */
export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Whole days from today until the given day (negative = in the past). */
export function daysUntil(key: string): number {
  const ms = parseDay(key).getTime() - parseDay(todayKey()).getTime();
  return Math.round(ms / 86_400_000);
}

export function dueState(key: string): DueState {
  const days = daysUntil(key);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= 3) return 'soon';
  return 'later';
}

/** Friendly label, e.g. "Today", "Tomorrow", "2 days overdue", "Fri, Dec 12". */
export function dueLabel(key: string): string {
  const days = daysUntil(key);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  if (days < 0) return `${-days} days overdue`;
  const date = parseDay(key);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, {
    weekday: days < 7 ? 'short' : undefined,
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  });
}

/**
 * When something last happened, e.g. "7:52 PM", "Yesterday, 7:52 PM"
 * or "Nov 28, 7:52 PM".
 */
export function updatedLabel(iso: string): string {
  const date = new Date(iso);
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const days = -daysUntil(`${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`);
  if (days === 0) return time;
  if (days === 1) return `Yesterday, ${time}`;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  const day = date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
  });
  return `${day}, ${time}`;
}

export const isOverdue =(t: { completed: boolean; dueDate?: string }) =>
  !t.completed && !!t.dueDate && daysUntil(t.dueDate) < 0;
