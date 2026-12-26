import type { Entry } from '@/api/types';
import { isToday, localDateKey } from './dates';
import { isGoalEntry, goalAmount } from './goals';
import { isHistoryEntry } from './goalHistory';
import { sumField } from './logTotals';

export type HealthSection = 'diet' | 'water' | 'workout';

export interface DaySectionsMet {
  date: string;
  letter: string;
  diet: boolean;
  water: boolean;
  workout: boolean;
}

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function metOnDate(historyEntries: Entry[], date: string): boolean {
  const entry = historyEntries.find((e) => isHistoryEntry(e) && e.payload.date === date);
  return typeof entry?.payload.progress === 'number' && entry.payload.progress >= 1;
}

export interface TodayMet {
  diet: boolean;
  water: boolean;
  workout: boolean;
}

/** Every calendar day a workout session was finished on. */
export function workoutDoneDates(workoutEntries: Entry[]): Set<string> {
  return new Set(
    workoutEntries
      .filter((entry) => entry.payload.kind === 'session' && entry.status === 'done')
      .map((entry) => localDateKey(new Date(entry.updated_at))),
  );
}

/** Today's logged total for a Diet/Water-shaped module, against its goal entry. */
function goalMetToday(entries: Entry[], field: string): boolean {
  const goal = goalAmount(entries);
  if (goal == null) return false;
  const loggedToday = entries.filter(
    (entry) => !isGoalEntry(entry) && !isHistoryEntry(entry) && isToday(entry.created_at),
  );
  return sumField(loggedToday, field) >= goal;
}

/**
 * The day in progress, which no snapshot covers yet — read live from the
 * modules' own entries instead. Both the weekly bar and the month grid go
 * through here so they can't disagree about today.
 */
export function todayHealthMet(
  dietEntries: Entry[],
  waterEntries: Entry[],
  doneDates: Set<string>,
  now: Date = new Date(),
): TodayMet {
  return {
    diet: goalMetToday(dietEntries, 'calories'),
    water: goalMetToday(waterEntries, 'amountMl'),
    workout: doneDates.has(localDateKey(now)),
  };
}

/**
 * The last 7 calendar days ending today, oldest first, as a binary
 * met-goal/not per health section (see components/ui/WeeklyHealthBar.tsx —
 * each section always occupies its own third of the ring; only the fill
 * color reflects whether that day's goal was hit). Diet/Water read from
 * `kind: 'history'` entries snapshotted by db/dailyReset.ts right before it
 * clears each day's logged entries (>=100% progress counts as met); Workout
 * has no such snapshot because session entries are never deleted, so its
 * past days are derived straight from `workoutDoneDates`. Today never reads
 * history (nothing's been snapshotted for a day still in progress) — it
 * always uses the live `todayMet` values instead.
 */
export function lastSevenDaysHealth(
  dietHistory: Entry[],
  waterHistory: Entry[],
  workoutDoneDates: Set<string>,
  todayMet: TodayMet,
  now: Date = new Date(),
): DaySectionsMet[] {
  const days: DaySectionsMet[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now);
    d.setDate(d.getDate() - offset);
    const date = localDateKey(d);
    const isToday = offset === 0;
    days.push({
      date,
      letter: DAY_LETTERS[d.getDay()],
      diet: isToday ? todayMet.diet : metOnDate(dietHistory, date),
      water: isToday ? todayMet.water : metOnDate(waterHistory, date),
      workout: isToday ? todayMet.workout : workoutDoneDates.has(date),
    });
  }
  return days;
}
