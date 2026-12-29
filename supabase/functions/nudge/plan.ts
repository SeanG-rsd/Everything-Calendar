/**
 * Decides what to send, and when. No Deno or network code in here, so it runs
 * under Jest as well — index.ts is the part that talks to Supabase and Expo.
 */

export type Category =
  | 'morning'
  | 'weight'
  | 'todos'
  | 'calories'
  | 'dailyGoals'
  | 'workout'
  | 'praise'
  | 'wrapUp'
  | 'yearGoals'
  | 'away';

export interface NudgeSettings {
  enabled: boolean;
  /** 'HH:MM', local. */
  quietStart: string;
  quietEnd: string;
  maxPerDay: number;
  /** Switched-off kinds only; anything absent is on. */
  off: string[];
}

/** One kind of workout's week so far, Monday to Sunday. */
export interface WorkoutWeek {
  done: number;
  goal: number;
  doneToday: boolean;
}

/** What the phone last knew. Mirrors DaySummary in src/notifications/summary.ts. */
export interface DaySummary {
  day: string;
  tasks: { title: string; dueDate: string | null; dueTime: string | null; priority: string | null }[];
  doneToday: number;
  dailyGoals: { title: string; current: number; target: number; unit: string }[];
  calories: { eaten: number; goal: number } | null;
  lastWeighIn: string | null;
  /** App versions from before weekly goals send neither `gym` nor `cardio`. */
  workout: { next: string | null; doneToday: boolean; gym?: WorkoutWeek; cardio?: WorkoutWeek };
  yearGoals: { count: number; percent: number; titles: string[] };
}

export interface SentRecord {
  category: string;
  template: string;
  sentAt: Date;
}

export interface Nudge {
  category: Category;
  template: string;
  title: string;
  body: string;
  url: string;
}

export interface LocalClock {
  /** 'YYYY-MM-DD' */
  day: string;
  /** Minutes since local midnight. */
  minutes: number;
}

type Rand = () => number;

export function localClock(now: Date, timeZone: string): LocalClock {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export function isQuiet(minutes: number, settings: NudgeSettings): boolean {
  const start = toMinutes(settings.quietStart);
  const end = toMinutes(settings.quietEnd);
  // Quiet hours normally run past midnight, but needn't.
  return start > end ? minutes >= start || minutes < end : minutes >= start && minutes < end;
}

function awakeMinutes(settings: NudgeSettings): number {
  const quiet = (toMinutes(settings.quietStart) - toMinutes(settings.quietEnd) + 1440) % 1440;
  return quiet || 1440;
}

/** The wait after a send: spread so the daily cap roughly fills the day, but never evenly. */
export function nextGapMinutes(settings: NudgeSettings, rand: Rand): number {
  const even = awakeMinutes(settings) / Math.max(1, settings.maxPerDay);
  return Math.round(Math.max(30, even * (0.6 + rand() * 0.8)));
}

/**
 * A number in 0–1 that holds still all day for one purpose and moves the next.
 * The check runs every few minutes, so a fresh random start time per run would
 * mean every window effectively opened at its earliest minute.
 */
function dailyJitter(day: string, purpose: string): number {
  let hash = 2166136261;
  for (const char of `${day}:${purpose}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

function pick<T>(items: T[], rand: Rand): T {
  return items[Math.min(items.length - 1, Math.floor(rand() * items.length))];
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00Z`) - Date.parse(`${from}T00:00Z`)) / 86_400_000);
}

/** Monday 0 … Sunday 6. */
function weekdayIndex(day: string): number {
  return (new Date(`${day}T00:00Z`).getUTCDay() + 6) % 7;
}

interface WorkoutNeed {
  type: 'gym' | 'cardio';
  done: number;
  /** 0 when the app didn't say, being too old to have weekly goals. */
  goal: number;
  behind: boolean;
}

/**
 * The workouts today still calls for if the week's goals are to be met. A kind
 * already done today, or ahead of an even pace through the week, isn't one.
 */
export function workoutNeeds(summary: DaySummary, day: string): WorkoutNeed[] {
  const { next, gym, cardio, doneToday } = summary.workout;
  const fresh = summary.day === day;
  if (!gym && !cardio) {
    return next != null && !(fresh && doneToday) ? [{ type: 'gym', done: 0, goal: 0, behind: false }] : [];
  }

  const daysGone = weekdayIndex(day);
  const daysLeft = 7 - daysGone;
  // Last week's workouts say nothing about this week.
  const sameWeek = daysBetween(summary.day, day) <= daysGone;

  function need(type: 'gym' | 'cardio', week: WorkoutWeek | undefined): WorkoutNeed[] {
    if (!week || (fresh && week.doneToday)) return [];
    const done = sameWeek ? week.done : 0;
    const left = week.goal - done;
    if (left <= 0) return [];
    // Short of where an even pace had it by last night, or with no days left to skip.
    const behind = done < Math.floor((week.goal * daysGone) / 7) || left >= daysLeft;
    const dueToday = done < Math.ceil((week.goal * (daysGone + 1)) / 7);
    return behind || dueToday ? [{ type, done, goal: week.goal, behind }] : [];
  }
  // With no rotation, or all of it paused, there's no gym workout to suggest.
  return [...(next != null ? need('gym', gym) : []), ...need('cardio', cardio)];
}

interface Facts {
  task: string;
  open: number;
  overdue: number;
  done: number;
  goal: string;
  goalsLeft: number;
  goalsDone: number;
  goalsTotal: number;
  eaten: string;
  calorieGoal: string;
  caloriesLeft: string;
  workout: string;
  workoutNeed: WorkoutNeed | null;
  /** Of the need above. */
  workoutsLeft: number;
  bothBehind: boolean;
  weekDaysLeft: number;
  yearGoal: string;
  yearPercent: number;
  daysAway: number;
}

interface Template {
  id: string;
  /** Gentle before 4pm, direct after; untagged ones suit either. */
  tone?: 'gentle' | 'direct';
  when?: (facts: Facts) => boolean;
  title: (facts: Facts) => string;
  body: (facts: Facts) => string;
}

function t(
  id: string,
  title: string | ((f: Facts) => string),
  body: string | ((f: Facts) => string),
  extra: Pick<Template, 'tone' | 'when'> = {},
): Template {
  const fn = (value: string | ((f: Facts) => string)) => (typeof value === 'string' ? () => value : value);
  return { id, title: fn(title), body: fn(body), ...extra };
}

const onPace = (type: WorkoutNeed['type']) => (f: Facts) => f.workoutNeed?.type === type && !f.workoutNeed.behind;
const behind = (type: WorkoutNeed['type']) => (f: Facts) => f.workoutNeed?.type === type && f.workoutNeed.behind;
const score = (f: Facts) => `${f.workoutNeed?.done} of ${f.workoutNeed?.goal}`;

const TEMPLATES: Record<Category, Template[]> = {
  morning: [
    t('morning-1', 'Good morning', (f) => `${plural(f.open, 'task')} on the list today. First up: ${f.task}`),
    t('morning-2', 'New day, clean slate', (f) => `Start with "${f.task}" and the rest gets easier.`),
    t('morning-3', "Here's your day", (f) => `${plural(f.open, 'task')}, ${plural(f.goalsTotal, 'daily goal')}. What's the one that matters most?`),
    t('morning-4', 'Pick one thing', (f) => `If you only finish "${f.task}" today, is that a good day?`),
    t('morning-5', 'Up and at it', (f) => `${f.workout} day is next in your rotation, and ${plural(f.open, 'task')} waiting.`, { when: (f) => f.workout !== '' }),
    t('morning-6', 'Before the day gets loud', (f) => `Take a look at your list. ${f.task} is at the top.`),
  ],
  weight: [
    t('weight-1', 'Quick weigh-in?', 'Takes ten seconds and keeps your chart honest.', { tone: 'gentle' }),
    t('weight-2', 'Hop on the scale', 'One number, then on with your day.', { tone: 'gentle' }),
    t('weight-3', 'No weigh-in yet today', 'Log it now so the trend line stays unbroken.'),
    t('weight-4', 'What does the scale say?', "The number matters less than the habit. Log today's."),
    t('weight-5', 'Weight still missing', "Today's entry is blank. Fill it in before you forget.", { tone: 'direct' }),
    t('weight-6', 'Last call for the scale', "Don't leave a gap in the chart.", { tone: 'direct' }),
  ],
  todos: [
    t('todos-1', 'Still on your list', (f) => f.task),
    t('todos-2', 'Got a few minutes?', (f) => `"${f.task}" might fit right now.`, { tone: 'gentle' }),
    t('todos-3', (f) => `${plural(f.open, 'task')} to go`, (f) => `Knock out "${f.task}" next.`),
    t('todos-4', 'Quick check', (f) => `Are you working on "${f.task}", or around it?`),
    t('todos-5', 'One down, momentum up', (f) => `${plural(f.done, 'task')} finished today. Next: ${f.task}`, { when: (f) => f.done > 0 }),
    t('todos-6', (f) => `${plural(f.overdue, 'task')} overdue`, (f) => `Do it, move it or delete it. Starting with "${f.task}".`, { when: (f) => f.overdue > 0 }),
    t('todos-7', 'Two-minute start', (f) => `Just open "${f.task}" and do the first bit.`),
    t('todos-8', "Day's getting shorter", (f) => `${plural(f.open, 'task')} left. "${f.task}" won't do itself.`, { tone: 'direct' }),
    t('todos-9', 'Future you is asking', (f) => `Can you take care of "${f.task}" today?`),
    t('todos-10', 'Back on track', (f) => `Put the phone down after this one: ${f.task}`, { tone: 'direct' }),
  ],
  calories: [
    t('calories-1', 'Time to eat something', (f) => `${f.eaten} of ${f.calorieGoal} calories so far.`, { tone: 'gentle' }),
    t('calories-2', 'Running a little low', (f) => `You're at ${f.eaten} calories. A good snack would catch you up.`),
    t('calories-3', 'Fuel check', (f) => `${f.caloriesLeft} calories left to hit today's goal.`),
    t('calories-4', 'Eaten and not logged?', (f) => `The app has you at ${f.eaten} calories today.`),
    t('calories-5', "Don't fall behind on food", (f) => `${f.caloriesLeft} still to go, and the evening goes fast.`, { tone: 'direct' }),
    t('calories-6', 'Kitchen. Now.', (f) => `${f.eaten} of ${f.calorieGoal}. You've got ground to make up.`, { tone: 'direct' }),
  ],
  dailyGoals: [
    t('goals-1', 'Daily goals check', (f) => `${f.goalsDone} of ${f.goalsTotal} done. How about "${f.goal}"?`),
    t('goals-2', (f) => f.goal, 'Got time to move this one along?', { tone: 'gentle' }),
    t('goals-3', 'A little counts', (f) => `Even a few minutes on "${f.goal}" is progress.`),
    t('goals-4', (f) => `${plural(f.goalsLeft, 'daily goal')} left`, (f) => `Closest to hand: ${f.goal}`),
    t('goals-5', 'Tonight counts too', (f) => `"${f.goal}" is still open. Finish it before you switch off.`, { tone: 'direct' }),
    t('goals-6', 'No zero days', (f) => `Get "${f.goal}" moving before today's over.`, { tone: 'direct' }),
  ],
  workout: [
    t('workout-1', (f) => `${f.workout} day`, 'When are you training today?', { tone: 'gentle', when: onPace('gym') }),
    t('workout-2', 'Workout still open', (f) => `${f.workout} is next in your rotation.`, { when: onPace('gym') }),
    t('workout-3', 'Get moving', (f) => `The hardest set of ${f.workout} is putting your shoes on.`, { when: onPace('gym') }),
    t('workout-4', "Don't skip it", (f) => `${f.workout} is waiting. A short session still counts.`, { tone: 'direct', when: (f) => behind('gym')(f) || f.workoutNeed?.goal === 0 }),
    t('workout-5', 'Gym or excuses?', (f) => `${f.workout} isn't logged yet.`, { tone: 'direct', when: (f) => behind('gym')(f) || f.workoutNeed?.goal === 0 }),
    t('workout-6', (f) => `Gym: ${score(f)} this week`, (f) => `You're on pace. ${f.workout} keeps it that way.`, { when: (f) => onPace('gym')(f) && f.workoutNeed!.goal > 0 }),
    t('workout-7', (f) => `${score(f)} gym workouts`, (f) => `${f.workoutsLeft} to go and ${plural(f.weekDaysLeft, 'day')} left this week. ${f.workout} is up.`, { when: behind('gym') }),
    t('workout-8', 'The gym needs you today', (f) => `You're at ${score(f)} for the week. Get ${f.workout} done.`, { when: behind('gym') }),
    t('workout-9', 'Your week is slipping', (f) => `${plural(f.workoutsLeft, 'gym workout')} left. ${f.workout} today makes it ${f.workoutsLeft - 1}.`, { when: behind('gym') }),
    t('cardio-1', (f) => `Cardio: ${score(f)} this week`, 'Up for a run, ride or swim today?', { when: onPace('cardio') }),
    t('cardio-2', 'Good day for some cardio?', (f) => `One today makes it ${f.workoutNeed!.done + 1} of ${f.workoutNeed!.goal} this week.`, { when: onPace('cardio') }),
    t('cardio-3', (f) => `${score(f)} cardio workouts`, (f) => `${f.workoutsLeft} to go and ${plural(f.weekDaysLeft, 'day')} left this week. Run, ride or swim?`, { when: behind('cardio') }),
    t('cardio-4', 'Cardio is falling behind', (f) => `You're at ${score(f)} for the week. Even a short one counts.`, { when: behind('cardio') }),
    t('cardio-5', 'Get your heart rate up', (f) => `${plural(f.workoutsLeft, 'cardio workout')} left this week. Do one today.`, { when: behind('cardio') }),
    t('both-1', 'Make today count twice', (f) => `Gym and cardio are both behind this week. ${f.workout}, then a quick run?`, { when: (f) => f.bothBehind }),
  ],
  praise: [
    t('praise-1', 'List cleared', (f) => `${plural(f.done, 'task')} done and nothing left for today. Nice work.`),
    t('praise-2', 'Look at you', (f) => `Everything due today is finished. That's ${plural(f.done, 'task')}.`),
    t('praise-3', 'All done', 'Nothing left on today\'s list. Enjoy the rest of it.'),
    t('praise-4', 'Clean board', 'You did what you said you would today.'),
  ],
  wrapUp: [
    t('wrap-1', "How'd today go?", (f) => `${plural(f.done, 'task')} done, ${f.open} left. Move what's left to a day you'll do it.`),
    t('wrap-2', 'Close out the day', (f) => `${f.goalsDone} of ${f.goalsTotal} daily goals, ${plural(f.done, 'task')} finished. Anything left to log?`),
    t('wrap-3', 'Set up tomorrow', 'Two minutes on your list now makes for an easier morning.'),
    t('wrap-4', 'Last look', (f) => `${f.task} is still open. Tonight or tomorrow?`, { when: (f) => f.open > 0 }),
  ],
  yearGoals: [
    t('year-1', 'Monthly check-in', (f) => `Your year goals are at ${f.yearPercent}%. What moves this month?`),
    t('year-2', 'New month', (f) => `Remember "${f.yearGoal}"? Pick one step for this month.`),
    t('year-3', 'Zoom out', (f) => `${f.yearPercent}% of the way on your year goals. Take a minute to update them.`),
  ],
  away: [
    t('away-1', 'Been a minute', (f) => `${f.daysAway} days since you opened the app. ${f.task} is still there.`),
    t('away-2', 'Pick it back up', 'You don\'t have to catch up. Just do today.'),
    t('away-3', 'Your list misses you', (f) => `${plural(f.open, 'task')} waiting. Start with one.`),
    t('away-4', 'Fresh start', 'Off days happen. Open the list and choose one thing.'),
  ],
};

const URLS: Record<Category, string> = {
  morning: '/open/tasks',
  weight: '/open/weight',
  todos: '/open/tasks',
  calories: '/open/health?action=addFood',
  dailyGoals: '/open/daily-goals',
  workout: '/open/health',
  praise: '/open/tasks',
  wrapUp: '/open/tasks',
  yearGoals: '/open/goals',
  away: '/open/tasks',
};

const DAILY_LIMIT: Record<Category, number> = {
  morning: 1, weight: 2, todos: 4, calories: 3, dailyGoals: 3, workout: 3, praise: 1, wrapUp: 1, yearGoals: 1, away: 1,
};

const NO_REPEAT_DAYS = 4;
const EVENING = 16 * 60;

export interface PlanInput {
  settings: NudgeSettings;
  summary: DaySummary;
  /** The last month or so, any order. */
  sent: SentRecord[];
  now: Date;
  timeZone: string;
  rand?: Rand;
  /** Skips quiet hours, the cap and random holding back, for trying it out. */
  force?: boolean;
}

export function planNudge({ settings, summary, sent, now, timeZone, rand = Math.random, force = false }: PlanInput): Nudge | null {
  const clock = localClock(now, timeZone);
  const { minutes, day } = clock;
  if (!force && (!settings.enabled || isQuiet(minutes, settings))) return null;

  const sentToday = sent.filter((record) => localClock(record.sentAt, timeZone).day === day);
  if (!force && sentToday.length >= settings.maxPerDay) return null;

  // Minutes into the waking day, which is what the windows below count in — so
  // they follow someone who starts at 5am or at 11.
  const wake = toMinutes(settings.quietEnd);
  const awake = (minutes - wake + 1440) % 1440;
  const dayLength = awakeMinutes(settings);
  const dayFraction = Math.min(1, awake / dayLength);

  // The day's first nudge mustn't land the instant quiet hours lift every day.
  if (!force && awake < dailyJitter(day, 'wake') * 75) return null;

  // Yesterday's tallies say nothing about today; the task list still holds.
  const fresh = summary.day === day;
  const daysAway = Math.max(0, daysBetween(summary.day, day));
  const due = summary.tasks.filter((task) => task.dueDate != null && task.dueDate <= day);
  // With nothing dated for today, the undated ones are what's left to do.
  const open = due.length > 0 ? due : summary.tasks.filter((task) => task.dueDate == null);
  const overdue = due.filter((task) => task.dueDate! < day).length;
  const important = open.filter((task) => task.priority === 'high');
  const done = fresh ? summary.doneToday : 0;
  const goals = summary.dailyGoals.map((goal) => (fresh ? goal : { ...goal, current: 0 }));
  const goalsLeft = goals.filter((goal) => goal.current < goal.target);
  const eaten = fresh ? (summary.calories?.eaten ?? 0) : 0;
  const calorieGoal = summary.calories?.goal ?? 0;
  const needs = workoutNeeds(summary, day);
  const needsBehind = needs.filter((need) => need.behind);
  const workoutNeed = needs.length > 0 ? pick(needsBehind.length > 0 ? needsBehind : needs, rand) : null;

  const facts: Facts = {
    task: open.length > 0 ? pick(important.length > 0 && rand() < 0.6 ? important : open, rand).title : '',
    open: open.length,
    overdue,
    done,
    goal: goalsLeft.length > 0 ? pick(goalsLeft, rand).title : '',
    goalsLeft: goalsLeft.length,
    goalsDone: goals.length - goalsLeft.length,
    goalsTotal: goals.length,
    eaten: Math.round(eaten).toLocaleString('en-US'),
    calorieGoal: Math.round(calorieGoal).toLocaleString('en-US'),
    caloriesLeft: Math.max(0, Math.round(calorieGoal - eaten)).toLocaleString('en-US'),
    workout: summary.workout.next ?? '',
    workoutNeed,
    workoutsLeft: workoutNeed ? workoutNeed.goal - workoutNeed.done : 0,
    bothBehind: needsBehind.length === 2,
    weekDaysLeft: 7 - weekdayIndex(day),
    yearGoal: summary.yearGoals.titles.length > 0 ? pick(summary.yearGoals.titles, rand) : '',
    yearPercent: summary.yearGoals.percent,
    daysAway,
  };

  /** Past a start that sits somewhere in `from`–`to` of the waking day, different each day. */
  const opened = (purpose: string, from: number, to: number) =>
    dayFraction >= from + dailyJitter(day, purpose) * (to - from);
  const hoursSince = (category: Category) =>
    Math.min(...sentToday.filter((r) => r.category === category).map((r) => (now.getTime() - r.sentAt.getTime()) / 3_600_000), Infinity);

  // How far eating lags an even pace that finishes a little before bedtime.
  const pace = Math.min(1, Math.max(0, (dayFraction - 0.05) / 0.85));
  const calorieLag = calorieGoal > 0 ? pace - eaten / calorieGoal : 0;

  // Being on pace earns one mention a day; only falling behind is worth more.
  const workoutsMentioned = sentToday.filter((r) => r.category === 'workout').length;
  const workoutLimit = !workoutNeed ? 0 : workoutNeed.behind ? DAILY_LIMIT.workout : workoutNeed.goal > 0 ? 1 : 2;

  /** 0 rules a kind out right now; otherwise how much it matters. */
  const urgency: Record<Category, number> = {
    morning: dayFraction < 0.2 && open.length > 0 ? 0.95 : 0,
    weight: summary.lastWeighIn !== day && opened('weight', 0, 0.16) && hoursSince('weight') > 3 ? 0.9 - dayFraction * 0.4 : 0,
    todos: open.length > 0 ? Math.min(0.95, 0.45 + open.length * 0.04 + overdue * 0.08 + dayFraction * 0.15) : 0,
    calories: calorieLag > 0.12 && opened('calories', 0.15, 0.3) ? Math.min(1, 0.4 + calorieLag * 1.2) : 0,
    dailyGoals: goalsLeft.length > 0 && opened('goals', 0.2, 0.4) ? 0.4 + dayFraction * 0.35 : 0,
    workout:
      workoutsMentioned < workoutLimit && opened('workout', 0.35, 0.6)
        ? (workoutNeed?.behind ? 0.65 : 0.45) + dayFraction * 0.4
        : 0,
    praise: fresh && done > 0 && due.length === 0 ? 0.75 : 0,
    wrapUp: opened('wrap', 0.86, 0.95) && (open.length > 0 || goals.length > 0) ? 0.9 : 0,
    yearGoals:
      summary.yearGoals.count > 0 && Number(day.slice(8)) <= 5 &&
      !sent.some((r) => r.category === 'yearGoals' && localClock(r.sentAt, timeZone).day.slice(0, 7) === day.slice(0, 7))
        ? 0.6
        : 0,
    away: daysAway >= 2 ? 0.95 : 0,
  };

  const last = sentToday.reduce<SentRecord | null>((a, b) => (a && a.sentAt > b.sentAt ? a : b), null);
  const candidates = (Object.keys(urgency) as Category[])
    .filter((category) => urgency[category] > 0 && !settings.off.includes(category))
    .filter((category) => sentToday.filter((r) => r.category === category).length < DAILY_LIMIT[category])
    .map((category) => ({
      category,
      // The spread is what stops the same day playing out in the same order every time.
      score: urgency[category] * (0.6 + rand() * 0.8) * (last?.category === category ? 0.4 : 1),
    }))
    .sort((a, b) => b.score - a.score);

  // Sometimes holding off a check or two keeps even the gaps from being predictable.
  if (candidates.length === 0 || (!force && rand() < 0.25)) return null;

  const { category } = candidates[0];
  const template = chooseTemplate(category, facts, sent, now, minutes >= EVENING ? 'direct' : 'gentle', rand);
  return {
    category,
    template: template.id,
    title: template.title(facts),
    body: template.body(facts),
    url: URLS[category],
  };
}

function chooseTemplate(category: Category, facts: Facts, sent: SentRecord[], now: Date, tone: 'gentle' | 'direct', rand: Rand): Template {
  const usable = TEMPLATES[category].filter(
    (template) => (!template.tone || template.tone === tone) && (!template.when || template.when(facts)),
  );
  const lastUsed = (template: Template) =>
    Math.max(0, ...sent.filter((record) => record.template === template.id).map((record) => record.sentAt.getTime()));
  const unseen = usable.filter((template) => now.getTime() - lastUsed(template) > NO_REPEAT_DAYS * 86_400_000);
  // All of them used lately: the one from longest ago is the least stale.
  return unseen.length > 0 ? pick(unseen, rand) : [...usable].sort((a, b) => lastUsed(a) - lastUsed(b))[0];
}
