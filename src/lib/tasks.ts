import type { Entry, EntryUpdate } from '@/api/types';
import { formatDateOnly, parseDateOnly, todayIso } from './date';
import { addDays, daysBetween } from './quickDates';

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

/**
 * What a section header's badge shows. `open` is what's actually left to do;
 * `total` includes the ones already checked off, which stay visible for the
 * rest of the day they were finished on (see db/dailyReset.ts).
 */
export function taskCounts(tasks: Entry[]): { open: number; total: number } {
  return {
    open: tasks.filter((task) => task.status !== 'done').length,
    total: tasks.length,
  };
}

/**
 * The board's first column holds whatever is in no section, so unlike the rest
 * it has no entry of its own to carry a name. A single `kind: 'prefs'` entry
 * holds that instead, written the first time it's renamed.
 */
export function isPrefsEntry(entry: Entry): boolean {
  return entry.payload.kind === 'prefs';
}

export const DEFAULT_GENERAL_NAME = 'General';

export function generalName(prefs: Entry | null): string {
  const name = prefs?.payload.generalName;
  return typeof name === 'string' && name.trim() ? name : DEFAULT_GENERAL_NAME;
}

/** 'HH:MM' (24h), only meaningful alongside a due date. */
export function taskDueTime(entry: Entry): string | null {
  const value = entry.payload.dueTime;
  return typeof value === 'string' && /^\d{2}:\d{2}$/.test(value) ? value : null;
}

export function taskDescription(entry: Entry): string {
  return typeof entry.payload.description === 'string' ? entry.payload.description : '';
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export function taskSubtasks(entry: Entry): Subtask[] {
  return Array.isArray(entry.payload.subtasks) ? (entry.payload.subtasks as Subtask[]) : [];
}

/**
 * The due date carries the anchor, so "every Monday" is just `week` on a task
 * due on a Monday — there's no separate weekday to keep in step with it.
 */
export type Repeat = 'day' | 'weekday' | 'week' | 'month' | 'year';

export const REPEATS: Repeat[] = ['day', 'weekday', 'week', 'month', 'year'];

export function taskRepeat(entry: Entry): Repeat | null {
  const value = entry.payload.repeat;
  return REPEATS.includes(value as Repeat) ? (value as Repeat) : null;
}

export function repeatLabel(repeat: Repeat, dueDate: string | null): string {
  if (repeat === 'week' && dueDate) {
    return `Every ${parseDateOnly(dueDate).toLocaleDateString(undefined, { weekday: 'long' })}`;
  }
  return `Every ${repeat}`;
}

/** `count` months on, held to the last day of a month too short for the anchor's day. */
function addMonths(date: Date, count: number): Date {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + count + 1, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + count, Math.min(date.getDate(), lastDay));
}

/** The first occurrence after both the current due date and today, so catching up on a late one doesn't queue up more late ones. */
export function nextOccurrence(repeat: Repeat, dueDate: string | null, today: string = todayIso()): string {
  const start = parseDateOnly(dueDate ?? today);
  // Each step counts from the original date: stepping from the previous result
  // would let a clamped Feb 28 turn a "31st of the month" task into a 28th one.
  for (let step = 1; ; step += 1) {
    let next: Date;
    if (repeat === 'month') next = addMonths(start, step);
    else if (repeat === 'year') next = addMonths(start, step * 12);
    else next = addDays(start, repeat === 'week' ? step * 7 : step);

    if (repeat === 'weekday' && (next.getDay() === 0 || next.getDay() === 6)) continue;
    const iso = formatDateOnly(next);
    if (iso > today) return iso;
  }
}

/**
 * What ticking a task's checkbox writes. A repeating task never becomes `done`
 * — it rolls on to its next date with its subtasks unticked, and remembers the
 * day it was last completed so that day's tally can still count it.
 */
export function togglePatch(entry: Entry, today: string = todayIso()): EntryUpdate {
  if (entry.status === 'done') return { status: 'active' };
  const repeat = taskRepeat(entry);
  if (!repeat) return { status: 'done' };
  return {
    payload: {
      ...entry.payload,
      dueDate: nextOccurrence(repeat, taskDueDate(entry), today),
      subtasks: taskSubtasks(entry).map((subtask) => ({ ...subtask, done: false })),
      lastCompleted: today,
    },
  };
}

export function formatDueTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Finished tasks sink to the bottom of their column; the rest keep compareTasks' order. */
export function compareBoardTasks(a: Entry, b: Entry): number {
  const doneDiff = Number(a.status === 'done') - Number(b.status === 'done');
  return doneDiff !== 0 ? doneDiff : compareTasks(a, b);
}

/** For the date-led Today/Upcoming lists: day, then time (untimed last), then the usual order. */
export function compareByDue(a: Entry, b: Entry): number {
  const key = (entry: Entry) => `${taskDueDate(entry) ?? '9999'} ${taskDueTime(entry) ?? '99:99'}`;
  return key(a).localeCompare(key(b)) || compareTasks(a, b);
}

export function isSectionEntry(entry: Entry): boolean {
  return entry.payload.kind === 'section';
}

export function sectionName(entry: Entry): string {
  return typeof entry.payload.name === 'string' ? entry.payload.name : 'Section';
}

/** Falls back to id (creation order), which any renumbered order sits below — so new columns land last. */
export function sectionOrder(entry: Entry): number {
  return typeof entry.payload.sortOrder === 'number' ? entry.payload.sortOrder : entry.id;
}

export function sortedSections(entries: Entry[]): Entry[] {
  return entries.filter(isSectionEntry).sort((a, b) => sectionOrder(a) - sectionOrder(b) || a.id - b.id);
}

/** Everything that's an actual to-do rather than the board's own bookkeeping. */
export function isTodoEntry(entry: Entry): boolean {
  return !isSectionEntry(entry) && !isPrefsEntry(entry);
}
