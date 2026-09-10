import type { Entry } from '@/api/types';
import { localDateKey } from '../dates';
import { lastSevenDaysHealth, todayHealthMet, workoutDoneDates } from '../healthHistory';

function makeEntry(id: number, payload: Record<string, unknown>): Entry {
  return {
    id,
    module_id: 1,
    status: 'active',
    payload,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

function dateOffset(now: Date, offset: number): Date {
  const d = new Date(now);
  d.setDate(d.getDate() - offset);
  return d;
}

describe('lastSevenDaysHealth', () => {
  const now = new Date(2026, 7, 10); // 2026-08-10

  it('returns 7 days ending today, oldest first', () => {
    const days = lastSevenDaysHealth([], [], new Set(), { diet: false, water: false, workout: false }, now);
    expect(days).toHaveLength(7);
    expect(days[6].date).toBe(localDateKey(now));
    expect(days[0].date).toBe(localDateKey(dateOffset(now, 6)));
  });

  it('marks diet/water met when a history entry has progress >= 1, unmet below that', () => {
    const twoDaysAgo = localDateKey(dateOffset(now, 2));
    const threeDaysAgo = localDateKey(dateOffset(now, 3));
    const dietHistory = [
      makeEntry(1, { kind: 'history', date: twoDaysAgo, progress: 1.2 }),
      makeEntry(2, { kind: 'history', date: threeDaysAgo, progress: 0.6 }),
    ];

    const days = lastSevenDaysHealth(dietHistory, [], new Set(), { diet: false, water: false, workout: false }, now);
    const byDate = new Map(days.map((d) => [d.date, d.diet]));

    expect(byDate.get(twoDaysAgo)).toBe(true);
    expect(byDate.get(threeDaysAgo)).toBe(false);
  });

  it('treats a day with no history entry at all as unmet (renders gray, same as attempted-but-missed)', () => {
    const days = lastSevenDaysHealth([], [], new Set(), { diet: false, water: false, workout: false }, now);
    expect(days.every((d) => d.diet === false && d.water === false)).toBe(true);
  });

  it('marks workout met purely from workoutDoneDates, independent of history entries', () => {
    const fourDaysAgo = localDateKey(dateOffset(now, 4));
    const days = lastSevenDaysHealth(
      [],
      [],
      new Set([fourDaysAgo]),
      { diet: false, water: false, workout: false },
      now,
    );
    const byDate = new Map(days.map((d) => [d.date, d.workout]));
    expect(byDate.get(fourDaysAgo)).toBe(true);
  });

  it("always uses the live todayMet for today, ignoring any history entry dated today", () => {
    const todayKey = localDateKey(now);
    const dietHistory = [makeEntry(1, { kind: 'history', date: todayKey, progress: 1 })];

    const days = lastSevenDaysHealth(
      dietHistory,
      [],
      new Set([todayKey]),
      { diet: false, water: true, workout: false },
      now,
    );

    expect(days[6]).toMatchObject({ diet: false, water: true, workout: false });
  });
});

function loggedToday(id: number, payload: Record<string, unknown>): Entry {
  return { ...makeEntry(id, payload), created_at: new Date().toISOString() };
}

describe('workoutDoneDates', () => {
  it('collects the dates finished sessions were last touched on', () => {
    const done = {
      ...makeEntry(1, { kind: 'session' }),
      status: 'done',
      updated_at: new Date(2026, 7, 10, 18, 30).toISOString(),
    };
    const unfinished = { ...makeEntry(2, { kind: 'session' }), updated_at: done.updated_at };
    const notASession = { ...makeEntry(3, { kind: 'template' }), status: 'done' };

    expect(workoutDoneDates([done, unfinished, notASession])).toEqual(new Set(['2026-08-10']));
  });
});

describe('todayHealthMet', () => {
  const now = new Date(2026, 7, 10);

  it('counts a section as met once today’s logged total reaches the goal', () => {
    const diet = [
      makeEntry(1, { kind: 'goal', amount: 2000 }),
      loggedToday(2, { calories: 1200 }),
      loggedToday(3, { calories: 900 }),
    ];
    const water = [makeEntry(4, { kind: 'goal', amount: 2000 }), loggedToday(5, { amountMl: 500 })];

    expect(todayHealthMet(diet, water, new Set(['2026-08-10']), now)).toEqual({
      diet: true,
      water: false,
      workout: true,
    });
  });

  it('is never met without a goal to measure against', () => {
    expect(todayHealthMet([loggedToday(1, { calories: 9000 })], [], new Set(), now).diet).toBe(false);
  });

  it('ignores totals logged on an earlier day', () => {
    const diet = [
      makeEntry(1, { kind: 'goal', amount: 100 }),
      makeEntry(2, { calories: 500 }), // created_at is 2026-01-01
    ];

    expect(todayHealthMet(diet, [], new Set(), now).diet).toBe(false);
  });
});
