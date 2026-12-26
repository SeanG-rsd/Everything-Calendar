import type { Entry } from '@/api/types';
import { parseDateOnly } from '@/lib/date';
import { formatDueTime, isTodoEntry, taskDueDate, taskDueTime, taskTitle } from '@/lib/tasks';

export interface TaskReminder {
  id: string;
  title: string;
  body: string;
  date: Date;
}

/** iOS keeps at most 64 scheduled notifications per app and drops the rest. */
const MAX_REMINDERS = 50;

/**
 * Tasks with a time get an exact reminder, scheduled on the phone itself so it
 * goes off to the minute and with no signal. Everything looser is Supabase's.
 */
export function upcomingReminders(todos: Entry[], now: Date = new Date()): TaskReminder[] {
  return todos
    .filter((entry) => isTodoEntry(entry) && entry.status !== 'done')
    .flatMap((entry) => {
      const dueDate = taskDueDate(entry);
      const dueTime = taskDueTime(entry);
      const lead = entry.payload.remindMinutes === undefined ? 0 : entry.payload.remindMinutes;
      if (!dueDate || !dueTime || typeof lead !== 'number') return [];

      const [hours, minutes] = dueTime.split(':').map(Number);
      const date = parseDateOnly(dueDate);
      date.setHours(hours, minutes - lead, 0, 0);
      if (date <= now) return [];
      return [
        {
          id: `task-${entry.id}`,
          title: taskTitle(entry),
          body: lead === 0 ? 'Due now' : `Due at ${formatDueTime(dueTime)}`,
          date,
        },
      ];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, MAX_REMINDERS);
}
