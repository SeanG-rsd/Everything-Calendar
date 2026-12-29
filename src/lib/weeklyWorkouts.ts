import type { Entry } from '@/api/types';
import { localDateKey } from './dates';
import { addDays, weekdayIndex } from './quickDates';
import {
  formatDistance,
  formatDuration,
  isSessionEntry,
  sessionExercises,
  unitOf,
  type DistanceUnit,
  type SessionExercise,
} from './workouts';

/** The two things a week's workouts are counted as, each towards a goal of its own. */
export type WorkoutType = 'gym' | 'cardio';

export const WORKOUT_TYPES: WorkoutType[] = ['gym', 'cardio'];

export const WORKOUT_TYPE_LABELS: Record<WorkoutType, string> = { gym: 'Gym', cardio: 'Cardio' };

export interface CardioActivity {
  name: string;
  icon: 'walk-outline' | 'bicycle-outline' | 'water-outline';
  /** What its distance is usually given in; the form can still change it. */
  unit: DistanceUnit;
}

export const CARDIO_ACTIVITIES: CardioActivity[] = [
  { name: 'Running', icon: 'walk-outline', unit: 'mi' },
  { name: 'Biking', icon: 'bicycle-outline', unit: 'mi' },
  { name: 'Swimming', icon: 'water-outline', unit: 'm' },
];

/**
 * Only a session logged as cardio is cardio. A treadmill run inside a gym
 * workout is part of that workout, and sessions from before the two were told
 * apart carry no type at all, so everything else counts as the gym.
 */
export function workoutType(session: Entry): WorkoutType {
  return session.payload.workoutType === 'cardio' ? 'cardio' : 'gym';
}

/** `custom` keeps it out of the gym rotation, the same as any other one-off. See isCustomSession(). */
export function cardioSessionPayload(activity: string, exercise: SessionExercise): Record<string, unknown> {
  return { kind: 'session', custom: true, workoutType: 'cardio', day: activity, exercises: [exercise] };
}

/** "3.1 mi · 28:30", or whichever half was tracked. Null when neither was. */
export function describeCardio(session: Entry): string | null {
  const [exercise] = sessionExercises(session);
  if (!exercise) return null;
  const parts = [formatDistance(exercise.distance, unitOf(exercise)), formatDuration(exercise.durationSeconds)];
  return parts.filter((part) => part != null).join(' · ') || null;
}

export type WeeklyGoals = Record<WorkoutType, number>;

export const DEFAULT_WEEKLY_GOALS: WeeklyGoals = { gym: 6, cardio: 3 };

/** One entry holds both goals, written the first time either is changed. */
export function findWeeklyGoalsEntry(entries: Entry[]): Entry | undefined {
  return entries.find((entry) => entry.payload.kind === 'weeklyGoals');
}

export function weeklyGoals(entries: Entry[]): WeeklyGoals {
  const payload = findWeeklyGoalsEntry(entries)?.payload ?? {};
  const read = (type: WorkoutType) => {
    const value = payload[type];
    return typeof value === 'number' ? value : DEFAULT_WEEKLY_GOALS[type];
  };
  return { gym: read('gym'), cardio: read('cardio') };
}

export interface WeekProgress {
  done: number;
  goal: number;
  doneToday: boolean;
}

/** How each goal stands in the week `now` falls in, which starts on Monday. */
export function weekProgress(entries: Entry[], now: Date = new Date()): Record<WorkoutType, WeekProgress> {
  const goals = weeklyGoals(entries);
  const today = localDateKey(now);
  const monday = localDateKey(addDays(now, -weekdayIndex(now)));
  const sessions = entries
    .filter((entry) => isSessionEntry(entry) && entry.status === 'done')
    .map((entry) => ({ type: workoutType(entry), date: localDateKey(new Date(entry.updated_at)) }))
    .filter(({ date }) => date >= monday && date <= today);

  const read = (type: WorkoutType): WeekProgress => {
    const own = sessions.filter((session) => session.type === type);
    return { done: own.length, goal: goals[type], doneToday: own.some(({ date }) => date === today) };
  };
  return { gym: read('gym'), cardio: read('cardio') };
}

/** Today included, so it's 1 on a Sunday. */
export function daysLeftInWeek(now: Date = new Date()): number {
  return 7 - weekdayIndex(now);
}
