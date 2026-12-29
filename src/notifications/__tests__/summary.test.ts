import type { Entry } from '@/api/types';
import { buildSummary, type SummaryEntries } from '../summary';
import { upcomingReminders } from '../taskReminders';

const NOW = new Date(2027, 0, 6, 14, 0);
const TODAY = NOW.toISOString();
const YESTERDAY = new Date(2027, 0, 5, 14, 0).toISOString();
let id = 1;
const entry = (payload: Record<string, unknown>, status = 'active', at = TODAY): Entry => ({
  id: id++, module_id: 1, status, payload, created_at: at, updated_at: at,
});
const none: SummaryEntries = { todos: [], dailyGoals: [], diet: [], weight: [], workout: [], yearGoals: [], savings: [] };

it('describes an empty app without falling over', () => {
  expect(buildSummary(none, NOW)).toEqual({
    day: '2027-01-06', tasks: [], doneToday: 0, dailyGoals: [], calories: null, lastWeighIn: null,
    workout: {
      next: null, doneToday: false,
      gym: { done: 0, goal: 6, doneToday: false }, cardio: { done: 0, goal: 3, doneToday: false },
    },
    yearGoals: { count: 0, percent: 0, titles: [] },
  });
});

it("counts only today's progress", () => {
  const summary = buildSummary({
    ...none,
    todos: [
      entry({ kind: 'section', name: 'Homework' }),
      entry({ title: 'Later', dueDate: '2027-01-09' }),
      entry({ title: 'Now', dueDate: '2027-01-06', dueTime: '17:00', priority: 'high' }),
      entry({ title: 'Done today' }, 'done'),
      entry({ title: 'Done before' }, 'done', YESTERDAY),
      entry({ title: 'Vitamins', repeat: 'day', dueDate: '2027-01-07', lastCompleted: '2027-01-06' }),
    ],
    dailyGoals: [
      entry({ title: 'Read', target: 20, current: 5, unit: 'pages' }),
      entry({ title: 'Meditate', target: 10, current: 10 }, 'active', YESTERDAY),
      entry({ kind: 'history', date: '2027-01-05', progress: 1 }),
    ],
    diet: [entry({ kind: 'goal', amount: 2500 }), entry({ calories: 400 }), entry({ calories: 900 }, 'active', YESTERDAY)],
    weight: [entry({ date: '2027-01-05', weightLbs: 170 })],
    workout: [
      entry({ kind: 'day', name: 'Push' }), entry({ kind: 'day', name: 'Pull' }),
      entry({ kind: 'session', day: 'Push' }, 'done'),
      entry({ kind: 'session', day: 'Running', custom: true, workoutType: 'cardio' }, 'done', YESTERDAY),
      entry({ kind: 'weeklyGoals', gym: 5, cardio: 2 }),
    ],
  }, NOW);

  expect(summary.tasks.map((task) => task.title)).toEqual(['Now', 'Vitamins', 'Later']);
  expect(summary.doneToday).toBe(2);
  expect(summary.dailyGoals.map((goal) => goal.current)).toEqual([5, 0]);
  expect(summary.calories).toEqual({ eaten: 400, goal: 2500 });
  expect(summary.lastWeighIn).toBe('2027-01-05');
  expect(summary.workout).toEqual({
    next: 'Pull', doneToday: true,
    gym: { done: 1, goal: 5, doneToday: true }, cardio: { done: 1, goal: 2, doneToday: false },
  });
});

it('schedules timed, unfinished, future tasks only', () => {
  const timed = (extra: Record<string, unknown>, status?: string) =>
    entry({ title: 'T', dueDate: '2027-01-06', dueTime: '17:00', ...extra }, status);
  const reminders = upcomingReminders([
    timed({ remindMinutes: 30 }), timed({}), timed({ remindMinutes: null }), timed({}, 'done'),
    timed({ dueTime: '13:00' }), timed({ dueTime: null }),
  ], NOW);
  expect(reminders.map((r) => [r.date.getHours(), r.date.getMinutes()])).toEqual([[16, 30], [17, 0]]);
});
