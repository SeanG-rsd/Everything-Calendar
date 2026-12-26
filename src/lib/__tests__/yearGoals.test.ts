import type { Entry } from '@/api/types';
import { averageProgress, readGoal, yearElapsed } from '../yearGoals';

const entry = (payload: Record<string, unknown>, status = 'active', id = 1): Entry => ({
  id, module_id: 1, status, payload, created_at: '', updated_at: '',
});

describe('readGoal', () => {
  it('counts towards a number, capped at 100%', () => {
    expect(readGoal(entry({ type: 'number', current: 6, target: 24, unit: 'books' }), [], [])).toEqual({
      progress: 0.25, detail: '6 / 24 books',
    });
    expect(readGoal(entry({ type: 'number', current: 30, target: 24 }), [], []).progress).toBe(1);
  });

  it('follows milestones until ticked off', () => {
    const milestones = [{ done: true }, { done: false }];
    expect(readGoal(entry({ type: 'check', milestones }), [], []).progress).toBe(0.5);
    expect(readGoal(entry({ type: 'check', milestones }, 'done'), [], []).progress).toBe(1);
  });

  it('measures weight from where it started, in either direction', () => {
    const log = (weightLbs: number) => entry({ date: '2027-02-01', weightLbs });
    const lose = entry({ kind: 'goal', targetWeightLbs: 160, direction: 'lose' });
    const goal = entry({ type: 'weight', startWeightLbs: 180 });
    expect(readGoal(goal, [lose, log(175)], []).progress).toBe(0.25);
    expect(readGoal(goal, [lose, log(185)], []).progress).toBe(0);
    expect(readGoal(goal, [lose, log(155)], []).progress).toBe(1);
    const gain = entry({ kind: 'goal', targetWeightLbs: 200, direction: 'gain' });
    expect(readGoal(goal, [gain, log(190)], []).progress).toBe(0.5);
    expect(readGoal(goal, [], []).progress).toBe(0);
  });

  it('follows the linked savings goal', () => {
    const goal = entry({ type: 'savings', savingsId: 9 });
    expect(readGoal(goal, [], [entry({ current: 500, target: 2000 }, 'active', 9)]).progress).toBe(0.25);
    expect(readGoal(goal, [], []).progress).toBe(0);
  });
});

it('yearElapsed runs 0 to 1 across the year', () => {
  expect(yearElapsed(2027, new Date(2026, 11, 25))).toBe(0);
  expect(yearElapsed(2027, new Date(2027, 6, 2, 12))).toBeCloseTo(0.5, 2);
  expect(yearElapsed(2027, new Date(2028, 0, 1))).toBe(1);
  expect(averageProgress([])).toBe(0);
});
