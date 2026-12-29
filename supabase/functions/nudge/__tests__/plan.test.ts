import {
  isQuiet, localClock, nextGapMinutes, planNudge, workoutNeeds, type DaySummary, type NudgeSettings, type SentRecord,
} from '../plan';

const TZ = 'America/Los_Angeles';
const settings: NudgeSettings = { enabled: true, quietStart: '22:00', quietEnd: '07:30', maxPerDay: 8, off: [] };

function summary(day: string, patch: Partial<DaySummary> = {}): DaySummary {
  return {
    day,
    tasks: [
      { title: 'Finish essay', dueDate: day, dueTime: null, priority: 'high' },
      { title: 'Buy milk', dueDate: null, dueTime: null, priority: null },
    ],
    doneToday: 1,
    dailyGoals: [{ title: 'Read 20 pages', current: 5, target: 20, unit: 'pages' }],
    calories: { eaten: 500, goal: 2500 },
    lastWeighIn: null,
    workout: { next: 'Push', doneToday: false },
    yearGoals: { count: 2, percent: 10, titles: ['Run a marathon'] },
    ...patch,
  };
}

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** Plays out real days on the 10-minute check, the way index.ts drives it. */
function simulate(days: number, patch: (day: string) => Partial<DaySummary> = () => ({}), config = settings) {
  const rand = seeded(42);
  const sent: (SentRecord & { day: string; minutes: number; body: string })[] = [];
  let nextAt = 0;
  const start = Date.parse('2027-02-10T08:00:00Z');
  for (let tick = 0; tick < days * 144; tick += 1) {
    const now = new Date(start + tick * 600_000);
    if (now.getTime() < nextAt) continue;
    const clock = localClock(now, TZ);
    const nudge = planNudge({ settings: config, summary: summary(clock.day, patch(clock.day)), sent, now, timeZone: TZ, rand });
    if (!nudge) continue;
    sent.push({ category: nudge.category, template: nudge.template, body: nudge.body, sentAt: now, day: clock.day, minutes: clock.minutes });
    nextAt = now.getTime() + nextGapMinutes(config, rand) * 60_000;
  }
  return sent;
}

describe('across two weeks', () => {
  const sent = simulate(14);
  const byDay = Map.groupBy ? [...Map.groupBy(sent, (s) => s.day).values()] : [];

  it('keeps to quiet hours and the daily cap, and stays busy', () => {
    expect(byDay.length).toBeGreaterThanOrEqual(14);
    for (const day of byDay) {
      expect(day.length).toBeLessThanOrEqual(8);
      for (const s of day) expect(isQuiet(s.minutes, settings)).toBe(false);
    }
    expect(sent.length / 14).toBeGreaterThan(5);
  });

  it('starts at a different time each day', () => {
    const firsts = byDay.map((day) => day[0].minutes);
    expect(new Set(firsts).size).toBeGreaterThan(4);
    expect(Math.max(...firsts) - Math.min(...firsts)).toBeGreaterThan(30);
  });

  it('covers every kind the day calls for, with varied wording', () => {
    const kinds = new Set(sent.map((s) => s.category));
    for (const kind of ['weight', 'todos', 'calories', 'dailyGoals', 'workout', 'wrapUp']) expect(kinds).toContain(kind);
    expect(new Set(sent.map((s) => s.template)).size).toBeGreaterThan(20);
    for (const day of byDay) expect(new Set(day.map((s) => s.template)).size).toBe(day.length);
  });

  it('never leaves a blank in a message', () => {
    for (const s of sent) expect(s.body).not.toMatch(/undefined|NaN|""|: $/);
  });
});

const at = (iso: string) => new Date(iso);
const EVENING = at('2027-02-11T02:00:00Z'); // 6pm on the 10th in Los Angeles

function kindsAt(now: Date, patch: Partial<DaySummary>, config = settings, day = '2027-02-10') {
  const kinds = new Set<string>();
  for (let seed = 1; seed < 200; seed += 1) {
    const nudge = planNudge({ settings: config, summary: summary(day, patch), sent: [], now, timeZone: TZ, rand: seeded(seed * 7919) });
    if (nudge) kinds.add(nudge.category);
  }
  return kinds;
}

describe('planNudge', () => {
  it('leaves alone what is already done', () => {
    const kinds = kindsAt(EVENING, {
      lastWeighIn: '2027-02-10',
      calories: { eaten: 2400, goal: 2500 },
      dailyGoals: [{ title: 'Read', current: 20, target: 20, unit: '' }],
      workout: { next: 'Pull', doneToday: true },
    });
    expect([...kinds]).toEqual(['todos']);
  });

  it('praises a cleared list instead of nagging', () => {
    const kinds = kindsAt(EVENING, {
      tasks: [], doneToday: 3, lastWeighIn: '2027-02-10', calories: null, dailyGoals: [], workout: { next: null, doneToday: false },
    });
    expect([...kinds]).toEqual(['praise']);
  });

  it("does not trust yesterday's tallies", () => {
    const kinds = kindsAt(EVENING, { workout: { next: 'Push', doneToday: true }, calories: { eaten: 2500, goal: 2500 } }, settings, '2027-02-09');
    expect(kinds).toContain('workout');
    expect(kinds).toContain('calories');
  });

  it('says so after days away', () => {
    expect(kindsAt(EVENING, {}, settings, '2027-02-07')).toContain('away');
    expect(kindsAt(EVENING, {})).not.toContain('away');
  });

  it('respects switched-off kinds and the master switch', () => {
    expect(kindsAt(EVENING, {}, { ...settings, off: ['workout'] })).not.toContain('workout');
    expect(kindsAt(EVENING, {}, { ...settings, enabled: false }).size).toBe(0);
  });

  it('checks in on year goals once a month', () => {
    const now = at('2027-03-02T20:00:00Z');
    expect(kindsAt(now, {}, settings, '2027-03-02')).toContain('yearGoals');
    const sent = [{ category: 'yearGoals', template: 'year-1', sentAt: at('2027-03-01T20:00:00Z') }];
    for (let seed = 1; seed < 100; seed += 1) {
      const nudge = planNudge({ settings, summary: summary('2027-03-02'), sent, now, timeZone: TZ, rand: seeded(seed * 7919) });
      expect(nudge?.category).not.toBe('yearGoals');
    }
  });
});

describe('weekly workout goals', () => {
  // 2027-02-08 is a Monday, so the 14th is that week's Sunday.
  const week = (gymDone: number, cardioDone: number, today: { gym?: boolean; cardio?: boolean } = {}, next: string | null = 'Push') => ({
    workout: {
      next,
      doneToday: !!(today.gym || today.cardio),
      gym: { done: gymDone, goal: 6, doneToday: !!today.gym },
      cardio: { done: cardioDone, goal: 3, doneToday: !!today.cardio },
    },
  });
  const needs = (day: string, patch: Partial<DaySummary>, summaryDay = day) =>
    workoutNeeds(summary(summaryDay, patch), day).map((need) => `${need.type}${need.behind ? '!' : ''}`);

  it('asks for what an even pace through the week calls for', () => {
    expect(needs('2027-02-08', week(0, 0))).toEqual(['gym', 'cardio']); // Monday
    expect(needs('2027-02-09', week(1, 1))).toEqual(['gym']); // cardio is ahead
    expect(needs('2027-02-11', week(3, 0))).toEqual(['gym', 'cardio!']);
    expect(needs('2027-02-12', week(2, 2))).toEqual(['gym!', 'cardio']);
    expect(needs('2027-02-14', week(5, 2))).toEqual(['gym!', 'cardio!']); // the last chance for both
    expect(needs('2027-02-14', week(6, 3))).toEqual([]);
  });

  it('still asks for one kind when only the other is done today', () => {
    expect(needs('2027-02-11', week(4, 0, { gym: true }))).toEqual(['cardio!']);
    expect(needs('2027-02-11', week(1, 2, { cardio: true }))).toEqual(['gym!']);
  });

  it("starts the week over, rather than carrying last week's workouts in", () => {
    expect(needs('2027-02-10', week(6, 3), '2027-02-07')).toEqual(['gym!', 'cardio']);
    expect(needs('2027-02-10', week(6, 3), '2027-02-08')).toEqual([]);
  });

  it('leaves out a goal of zero, and the gym when the whole rotation is paused', () => {
    expect(needs('2027-02-11', week(0, 0, {}, null))).toEqual(['cardio!']);
    const noCardio = week(0, 0);
    noCardio.workout.cardio.goal = 0;
    expect(needs('2027-02-11', noCardio)).toEqual(['gym!']);
  });

  /** Workout nudges per day, over a run of days spent at a fixed distance from the pace. */
  function workoutsPerDay(days: number, patch: (day: string) => Partial<DaySummary>) {
    const sent = simulate(days, patch);
    const counts = new Map<string, number>(sent.map((s) => [s.day, 0]));
    const nudges = sent.filter((s) => s.category === 'workout');
    for (const s of nudges) counts.set(s.day, counts.get(s.day)! + 1);
    return { counts: [...counts.values()], nudges };
  }
  const weekday = (day: string) => (new Date(`${day}T00:00Z`).getUTCDay() + 6) % 7;

  it('mentions it at most once a day on pace, and up to three times when behind', () => {
    const paced = workoutsPerDay(14, (day) => week(Math.min(5, weekday(day)), Math.min(3, Math.ceil(((weekday(day) + 1) * 3) / 7))));
    // Sunday with one gym workout left is the last chance, so it's allowed to push.
    const beforeSunday = paced.nudges.filter((s) => weekday(s.day) < 6);
    expect(beforeSunday.length).toBeGreaterThan(5);
    expect(beforeSunday.length).toBe(new Set(beforeSunday.map((s) => s.day)).size);

    const late = workoutsPerDay(14, () => week(0, 0));
    expect(Math.max(...late.counts)).toBeLessThanOrEqual(3);
    expect(Math.max(...late.counts)).toBeGreaterThan(1);
    expect(late.nudges.length).toBeGreaterThan(paced.nudges.length);
    expect(new Set(late.nudges.map((s) => s.template)).size).toBeGreaterThan(5);
    for (const s of [...paced.nudges, ...late.nudges]) expect(s.body).not.toMatch(/undefined|NaN|null|-\d/);
  });

  it('says nothing once both goals are met', () => {
    expect(workoutsPerDay(7, () => week(6, 3)).nudges).toEqual([]);
  });
});
