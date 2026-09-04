import type { Entry } from '@/api/types';
import { parseDateOnly, todayIso } from './date';
import { daysBetween } from './quickDates';

export type Priority = 'low' | 'medium' | 'high';

export const PRIORITIES: Priority[] = ['high', 'medium', 'low'];

export const PRIORITY_LABELS: Record<Priority, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const PRIORITY_RANK: Record<Priority, number> = { high: 3, medium: 2, low: 1 };

export function taskTitle(entry: Entry): string {
  return typeof entry.payload.title === 'string' ? entry.payload.title : `Task #${entry.id}`;
}

export function taskPriority(entry: Entry): Priority | null {
  const value = entry.payload.priority;
  return value === 'low' || value === 'medium' || value === 'high' ? value : null;
}

export function taskDueDate(entry: Entry): string | null {
  return typeof entry.payload.dueDate === 'string' ? entry.payload.dueDate : null;
}

export function isTaskOverdue(entry: Entry): boolean {
  const dueDate = taskDueDate(entry);
  return dueDate != null && entry.status !== 'done' && dueDate < todayIso();
}

/** How soon a due date lands, which is what colours its chip — see components/ui/DueDateChip.tsx. */
export type DueDateProximity = 'overdue' | 'today' | 'tomorrow' | 'soon' | 'later';

/** 'soon' reaches to the end of the week ahead, the same span the picker's "Next week" shortcut covers. */
const SOON_DAYS = 7;

export function dueDateProximity(dueDate: string, from: string = todayIso()): DueDateProximity {
  const days = daysBetween(parseDateOnly(from), parseDateOnly(dueDate));
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return days <= SOON_DAYS ? 'soon' : 'later';
}

function priorityRank(entry: Entry): number {
  const priority = taskPriority(entry);
  return priority ? PRIORITY_RANK[priority] : 0;
}

/** High priority first, then soonest due date, undated/unprioritized tasks sort last. */
export function compareTasks(a: Entry, b: Entry): number {
  const rankDiff = priorityRank(b) - priorityRank(a);
  if (rankDiff !== 0) return rankDiff;

  const dueA = taskDueDate(a);
  const dueB = taskDueDate(b);
  if (dueA && dueB) return dueA < dueB ? -1 : dueA > dueB ? 1 : 0;
  if (dueA) return -1;
  if (dueB) return 1;

  return a.id - b.id;
}
