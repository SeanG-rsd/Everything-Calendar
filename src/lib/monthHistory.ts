import type { Entry } from '@/api/types';
import { localDateKey } from './dates';
import { historyProgressByDate } from './goalHistory';
import type { TodayMet } from './healthHistory';

/**
 * One cell of the month grid. The Health tab's weekly bar and the Daily Goals
 * tab's weekly bar each show one of these halves for the last 7 days; a cell
 * carries both, so the month view can draw the health sections as the ring and
 * the day's goal progress as the dot inside it (see components/ui/DayRing.tsx).
 */
export interface MonthDay {
  date: string;
  /** Day of the month, 1-31. */
  day: number;
  /** False for the leading/trailing cells that pad the grid out to whole weeks. */
  inMonth: boolean;
  isToday: boolean;
  /** Later today or beyond: drawn empty, since nothing was missed — it hasn't happened. */
  isFuture: boolean;
  diet: boolean;
  water: boolean;
  workout: boolean;
  goalProgress: number | null;
}

export interface MonthSources {
  /** `kind: 'history'` entries from the Daily Diet module (see db/dailyReset.ts). */
  dietHistory: Entry[];
  waterHistory: Entry[];
  /** Every date a workout session was finished on — workouts keep no history entries. */
  workoutDoneDates: Set<string>;
  /** `kind: 'history'` entries from the Daily Goals module. */
  goalsHistory: Entry[];
}

export interface TodayProgress extends TodayMet {
  goalProgress: number | null;
}

const MET = 1;

/** Sunday-first, matching the weekly bars' S M T W T F S. */
export const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function addMonths(date: Date, delta: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1);
}

export function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

export function monthLabel(date: Date): string {
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

/**
 * Every cell of `month`'s calendar grid, Sunday-first and padded with the
 * neighbouring months' days so each week is a full row of 7.
 *
 * Today never reads from history — dailyReset.ts only snapshots a day once
 * it's over — so it takes its values from the live `today` figures the tabs
 * already compute, exactly as lastSevenDays/lastSevenDaysHealth do.
 */
export function monthCells(
  month: Date,
  sources: MonthSources,
  today: TodayProgress,
  now: Date = new Date(),
): MonthDay[] {
  const dietByDate = historyProgressByDate(sources.dietHistory);
  const waterByDate = historyProgressByDate(sources.waterHistory);
  const goalsByDate = historyProgressByDate(sources.goalsHistory);
  const todayKey = localDateKey(now);

  const first = startOfMonth(month);
  const gridStart = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const cellCount = Math.ceil((first.getDay() + last.getDate()) / 7) * 7;

  const cells: MonthDay[] = [];
  for (let offset = 0; offset < cellCount; offset++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + offset);
    const date = localDateKey(d);
    const inMonth = isSameMonth(d, first);
    const isToday = date === todayKey;

    if (!inMonth || date > todayKey) {
      cells.push({
        date,
        day: d.getDate(),
        inMonth,
        isToday,
        isFuture: date > todayKey,
        diet: false,
        water: false,
        workout: false,
        goalProgress: null,
      });
      continue;
    }

    cells.push({
      date,
      day: d.getDate(),
      inMonth,
      isToday,
      isFuture: false,
      diet: isToday ? today.diet : (dietByDate.get(date) ?? 0) >= MET,
      water: isToday ? today.water : (waterByDate.get(date) ?? 0) >= MET,
      workout: isToday ? today.workout : sources.workoutDoneDates.has(date),
      goalProgress: isToday ? today.goalProgress : (goalsByDate.get(date) ?? null),
    });
  }
  return cells;
}

/** The same cells, chunked into the weeks that make up the grid's rows. */
export function monthWeeks(cells: MonthDay[]): MonthDay[][] {
  const weeks: MonthDay[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}
