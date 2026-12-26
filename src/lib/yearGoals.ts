import type { Entry } from '@/api/types';
import { entryWeightLbs, weightGoal, weightLogsSorted } from './weight';

export const GOAL_YEAR = 2027;

export const GOAL_AREAS = ['Health', 'Money', 'Career', 'Personal'] as const;
export type GoalArea = (typeof GOAL_AREAS)[number];

/**
 * - `check`: done or not
 * - `number`: counts up to a target by hand
 * - `weight` / `savings`: reads its numbers from those tabs, so it's never updated here
 */
export type YearGoalType = 'check' | 'number' | 'weight' | 'savings';

export interface Milestone {
  id: string;
  quarter: 1 | 2 | 3 | 4;
  title: string;
  done: boolean;
}

export interface YearGoal {
  year: number;
  title: string;
  area: GoalArea;
  type: YearGoalType;
  target?: number;
  current?: number;
  unit?: string;
  /** `weight`: what the scale said when the goal was set, which progress is measured from. */
  startWeightLbs?: number;
  /** `savings`: the Savings Goals entry it follows. */
  savingsId?: number;
  milestones: Milestone[];
}

export function yearGoal(entry: Entry): YearGoal {
  return entry.payload as unknown as YearGoal;
}

export function yearGoalsFor(entries: Entry[], year: number): Entry[] {
  return entries.filter((entry) => entry.payload.year === year);
}

export interface GoalReading {
  /** 0–1. */
  progress: number;
  /** "12 / 24 books", or why there's nothing to show yet. */
  detail: string;
}

function ratio(value: number, target: number): number {
  return target > 0 ? Math.max(0, Math.min(1, value / target)) : 0;
}

export function readGoal(entry: Entry, weightEntries: Entry[], savingsEntries: Entry[]): GoalReading {
  const goal = yearGoal(entry);

  if (goal.type === 'number') {
    const current = goal.current ?? 0;
    const target = goal.target ?? 0;
    return {
      progress: ratio(current, target),
      detail: `${current.toLocaleString()} / ${target.toLocaleString()}${goal.unit ? ` ${goal.unit}` : ''}`,
    };
  }

  if (goal.type === 'savings') {
    const linked = savingsEntries.find((candidate) => candidate.id === goal.savingsId);
    if (!linked) return { progress: 0, detail: 'Its savings goal was deleted' };
    const current = Number(linked.payload.current ?? 0);
    const target = Number(linked.payload.target ?? 0);
    return {
      progress: ratio(current, target),
      detail: `$${current.toLocaleString()} / $${target.toLocaleString()}`,
    };
  }

  if (goal.type === 'weight') {
    const target = weightGoal(weightEntries);
    const logs = weightLogsSorted(weightEntries);
    const latest = logs.length > 0 ? entryWeightLbs(logs[logs.length - 1]) : null;
    if (!target) return { progress: 0, detail: 'Set a goal in the Weight tab' };
    if (latest == null) return { progress: 0, detail: 'Log your weight to start' };
    const start = goal.startWeightLbs ?? latest;
    const reached =
      target.direction === 'lose' ? latest <= target.targetWeightLbs : latest >= target.targetWeightLbs;
    const span = target.targetWeightLbs - start;
    return {
      progress: reached ? 1 : span === 0 ? 0 : Math.max(0, Math.min(1, (latest - start) / span)),
      detail: `${latest} lbs, goal ${target.targetWeightLbs} lbs`,
    };
  }

  const done = entry.status === 'done';
  const milestones = goal.milestones ?? [];
  const doneCount = milestones.filter((milestone) => milestone.done).length;
  return {
    progress: done ? 1 : milestones.length > 0 ? doneCount / milestones.length : 0,
    detail: done ? 'Done' : milestones.length > 0 ? `${doneCount} / ${milestones.length} milestones` : 'Not done yet',
  };
}

/** How much of `year` has gone by, 0 before it starts. */
export function yearElapsed(year: number, now: Date = new Date()): number {
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  return Math.max(0, Math.min(1, (now.getTime() - start) / (end - start)));
}

export function averageProgress(readings: GoalReading[]): number {
  if (readings.length === 0) return 0;
  return readings.reduce((sum, reading) => sum + reading.progress, 0) / readings.length;
}
