import type { Entry } from '@/api/types';
import { isHistoryEntry } from '@/lib/goalHistory';
import { goalAmount, isGoalEntry } from '@/lib/goals';
import { localDateKey } from '@/lib/dates';
import { workoutDoneDates } from '@/lib/healthHistory';
import { sumField } from '@/lib/logTotals';
import { compareByDue, isTodoEntry, taskDueDate, taskDueTime, taskPriority, taskTitle } from '@/lib/tasks';
import { weekProgress, type WeekProgress } from '@/lib/weeklyWorkouts';
import { entryDate, weightLogsSorted } from '@/lib/weight';
import { dayName, isDayPaused, listDayEntries } from '@/lib/workoutDays';
import { computeNextDay } from '@/lib/workouts';
import { averageProgress, GOAL_YEAR, readGoal, yearGoal, yearGoalsFor } from '@/lib/yearGoals';

/** What Supabase is told about the day. Mirrored in supabase/functions/nudge/plan.ts. */
export interface DaySummary {
  day: string;
  tasks: { title: string; dueDate: string | null; dueTime: string | null; priority: string | null }[];
  doneToday: number;
  dailyGoals: { title: string; current: number; target: number; unit: string }[];
  calories: { eaten: number; goal: number } | null;
  lastWeighIn: string | null;
  /** `doneToday` is either kind; `gym` and `cardio` are each one's week so far. */
  workout: { next: string | null; doneToday: boolean; gym: WeekProgress; cardio: WeekProgress };
  yearGoals: { count: number; percent: number; titles: string[] };
}

export interface SummaryEntries {
  todos: Entry[];
  dailyGoals: Entry[];
  diet: Entry[];
  weight: Entry[];
  workout: Entry[];
  yearGoals: Entry[];
  savings: Entry[];
}

/** Enough for the messages to choose from without sending the whole list. */
const MAX_TASKS = 40;

export function buildSummary(entries: SummaryEntries, now: Date = new Date()): DaySummary {
  const day = localDateKey(now);
  // Checked rather than assumed: the daily reset only runs at launch, so an app
  // left open overnight still holds yesterday's numbers.
  const isFromToday = (iso: string) => localDateKey(new Date(iso)) === day;

  const todos = entries.todos.filter(isTodoEntry);
  const open = todos.filter((task) => task.status !== 'done').sort(compareByDue);

  const calorieGoal = goalAmount(entries.diet);
  const meals = entries.diet.filter(
    (entry) => !isGoalEntry(entry) && !isHistoryEntry(entry) && isFromToday(entry.created_at),
  );

  const days = listDayEntries(entries.workout);
  const nextWorkout = computeNextDay(
    entries.workout,
    days.map(dayName),
    days.filter((entry) => !isDayPaused(entry)).map(dayName),
  );

  const weighIns = weightLogsSorted(entries.weight);

  const yearGoals = yearGoalsFor(entries.yearGoals, GOAL_YEAR).map((entry) => ({
    title: yearGoal(entry).title,
    reading: readGoal(entry, entries.weight, entries.savings),
  }));

  return {
    day,
    tasks: open.slice(0, MAX_TASKS).map((task) => ({
      title: taskTitle(task),
      dueDate: taskDueDate(task),
      dueTime: taskDueTime(task),
      priority: taskPriority(task),
    })),
    // Repeating tasks never turn `done`; they note the day they were last ticked instead.
    doneToday: todos.filter(
      (task) => (task.status === 'done' && isFromToday(task.updated_at)) || task.payload.lastCompleted === day,
    ).length,
    dailyGoals: entries.dailyGoals
      .filter((entry) => !isHistoryEntry(entry) && Number(entry.payload.target) > 0)
      .map((entry) => ({
        title: String(entry.payload.title ?? 'Daily goal'),
        current: isFromToday(entry.updated_at) ? Number(entry.payload.current ?? 0) : 0,
        target: Number(entry.payload.target),
        unit: String(entry.payload.unit ?? ''),
      })),
    calories: calorieGoal ? { eaten: sumField(meals, 'calories'), goal: calorieGoal } : null,
    lastWeighIn: weighIns.length > 0 ? entryDate(weighIns[weighIns.length - 1]) : null,
    workout: {
      next: nextWorkout,
      doneToday: workoutDoneDates(entries.workout).has(day),
      ...weekProgress(entries.workout, now),
    },
    yearGoals: {
      count: yearGoals.length,
      percent: Math.round(averageProgress(yearGoals.map((goal) => goal.reading)) * 100),
      titles: yearGoals.filter((goal) => goal.reading.progress < 1).map((goal) => goal.title).slice(0, 10),
    },
  };
}
