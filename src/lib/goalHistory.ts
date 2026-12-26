import type { Entry } from '@/api/types';
import { localDateKey } from './dates';

/**
 * A day's finalized progress for a totals module (currently only "Daily
 * Goals") is a singleton-per-date entry (payload.kind === 'history'),
 * written by db/dailyReset.ts right before it zeroes a stale day's metrics
 * out — same co-located-entry pattern as lib/goals.ts and lib/workoutDays.ts.
 */
export function isHistoryEntry(entry: Entry): boolean {
  return entry.payload.kind === 'history';
}

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export interface DayProgress {
  date: string;
  letter: string;
  progress: number | null;
}

/** A module's finalized progress per calendar day, keyed by 'YYYY-MM-DD'. */
export function historyProgressByDate(entries: Entry[]): Map<string, number> {
  const byDate = new Map<string, number>();
  for (const entry of entries) {
    if (!isHistoryEntry(entry)) continue;
    const date = entry.payload.date;
    const progress = entry.payload.progress;
    if (typeof date === 'string' && typeof progress === 'number') {
      byDate.set(date, progress);
    }
  }
  return byDate;
}

export type ProgressBucket = 'none' | 'red' | 'orange' | 'yellow' | 'green';

/**
 * How a day's progress is coloured, shared by the weekly bar's dot
 * (components/ui/WeeklyProgressBar.tsx) and the month grid's centre dot
 * (components/ui/DayRing.tsx) so the two can never drift apart.
 */
export function progressBucket(progress: number | null): ProgressBucket {
  if (progress === null) return 'none';
  if (progress < 0.25) return 'red';
  if (progress < 0.5) return 'orange';
  if (progress < 0.8) return 'yellow';
  return 'green';
}

/**
 * The last 7 calendar days ending today, oldest first. Today never reads
 * from history (dailyReset only snapshots a day once it's over) — its value
 * always comes from `todayProgress`, the live in-progress total, so pass
 * `null` there when there are no metrics to track today rather than 0.
 */
export function lastSevenDays(
  historyEntries: Entry[],
  todayProgress: number | null,
  now: Date = new Date(),
): DayProgress[] {
  const progressByDate = historyProgressByDate(historyEntries);

  const days: DayProgress[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now);
    d.setDate(d.getDate() - offset);
    const date = localDateKey(d);
    days.push({
      date,
      letter: DAY_LETTERS[d.getDay()],
      progress: offset === 0 ? todayProgress : (progressByDate.get(date) ?? null),
    });
  }
  return days;
}
