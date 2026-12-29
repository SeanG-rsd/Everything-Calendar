import type { Entry } from '@/api/types';
import { workoutDoneDates } from '../healthHistory';
import {
  cardioSessionPayload,
  daysLeftInWeek,
  describeCardio,
  weeklyGoals,
  weekProgress,
} from '../weeklyWorkouts';
import { computeNextDay, emptyDraft, exerciseFromDraft } from '../workouts';

const WEDNESDAY = new Date(2027, 0, 6, 14, 0);
let id = 1;

function entry(payload: Record<string, unknown>, at: Date, status = 'done'): Entry {
  return { id: id++, module_id: 1, status, payload, created_at: at.toISOString(), updated_at: at.toISOString() };
}
const run = (fields: Record<string, string> = {}) =>
  exerciseFromDraft(emptyDraft({ title: 'Running', exerciseKind: 'cardio', ...fields }));
const gym = (at: Date, extra: Record<string, unknown> = {}, status?: string) =>
  entry({ kind: 'session', day: 'Push', exercises: [], ...extra }, at, status);
const cardio = (at: Date) => entry(cardioSessionPayload('Running', run()), at);

describe('weekProgress', () => {
  it('counts each kind from Monday, and both on the same day', () => {
    const week = weekProgress(
      [
        gym(new Date(2027, 0, 3, 23, 59)), // Sunday: last week
        gym(new Date(2027, 0, 4, 0, 1)),
        gym(new Date(2027, 0, 5, 9, 0)),
        cardio(new Date(2027, 0, 5, 18, 0)),
        cardio(WEDNESDAY),
      ],
      WEDNESDAY,
    );
    expect(week.gym).toEqual({ done: 2, goal: 6, doneToday: false });
    expect(week.cardio).toEqual({ done: 2, goal: 3, doneToday: true });
  });

  it('leaves out unfinished sessions, and counts cardio inside a gym session as gym', () => {
    const week = weekProgress(
      [gym(WEDNESDAY, {}, 'active'), gym(WEDNESDAY, { custom: true, exercises: [run()] })],
      WEDNESDAY,
    );
    expect(week.gym.done).toBe(1);
    expect(week.cardio.done).toBe(0);
  });

  it('keeps Sunday in the week that started the Monday before', () => {
    const sunday = new Date(2027, 0, 10, 20, 0);
    expect(weekProgress([gym(new Date(2027, 0, 4, 9, 0))], sunday).gym.done).toBe(1);
    expect(daysLeftInWeek(sunday)).toBe(1);
    expect(daysLeftInWeek(new Date(2027, 0, 11))).toBe(7);
  });
});

it('reads goals that were changed, zero included', () => {
  expect(weeklyGoals([])).toEqual({ gym: 6, cardio: 3 });
  expect(weeklyGoals([entry({ kind: 'weeklyGoals', gym: 4, cardio: 0 }, WEDNESDAY)])).toEqual({ gym: 4, cardio: 0 });
});

describe('a cardio session', () => {
  it('describes whatever was tracked', () => {
    const session = (fields: Record<string, string>) => entry(cardioSessionPayload('Running', run(fields)), WEDNESDAY);
    expect(describeCardio(session({ distance: '3.1', minutes: '28', seconds: '30' }))).toBe('3.1 mi · 28:30');
    expect(describeCardio(session({ minutes: '20' }))).toBe('20:00');
    expect(describeCardio(session({}))).toBeNull();
  });

  it('marks the day as worked out without moving the gym rotation on', () => {
    const entries = [gym(new Date(2027, 0, 5, 9, 0)), cardio(WEDNESDAY)];
    expect(workoutDoneDates(entries).has('2027-01-06')).toBe(true);
    expect(computeNextDay(entries, ['Push', 'Pull'], ['Push', 'Pull'])).toBe('Pull');
  });
});
