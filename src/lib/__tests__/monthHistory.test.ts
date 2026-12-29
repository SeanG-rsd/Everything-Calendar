import type { Entry } from '@/api/types';
import { parseDateOnly } from '../date';
import {
  addMonths,
  isSameMonth,
  monthCells,
  monthWeeks,
  startOfMonth,
  type MonthSources,
  type TodayProgress,
} from '../monthHistory';

function history(id: number, date: string, progress: number): Entry {
  return {
    id,
    module_id: 1,
    status: 'active',
    payload: { kind: 'history', date, progress },
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

const NOW = new Date(2026, 8, 9); // 9 September 2026
const SEPTEMBER = new Date(2026, 8, 1);

const NO_SOURCES: MonthSources = {
  dietHistory: [],
  waterHistory: [],
  workoutDoneDates: new Set<string>(),
  goalsHistory: [],
};

const NOTHING_TODAY: TodayProgress = {
  diet: false,
  water: false,
  workout: false,
  goalProgress: null,
};

function cellsFor(sources = NO_SOURCES, today = NOTHING_TODAY, month = SEPTEMBER) {
  return monthCells(month, sources, today, NOW);
}

function cellFor(date: string, sources = NO_SOURCES, today = NOTHING_TODAY) {
  const cell = cellsFor(sources, today).find((c) => c.date === date);
  if (!cell) throw new Error(`no cell for ${date}`);
  return cell;
}

describe('monthCells', () => {
  it('pads out to whole weeks starting on a Monday', () => {
    const cells = cellsFor();

    expect(cells.length % 7).toBe(0);
    expect(parseDateOnly(cells[0].date).getDay()).toBe(1);
    expect(parseDateOnly(cells[cells.length - 1].date).getDay()).toBe(0);
  });

  it('gives a month that starts on a Sunday a first row for it', () => {
    const cells = cellsFor(NO_SOURCES, NOTHING_TODAY, new Date(2026, 10, 1)); // 1 November is a Sunday

    expect(cells[6].date).toBe('2026-11-01');
    expect(cells.filter((cell) => cell.inMonth)).toHaveLength(30);
  });

  it('marks exactly the month’s own days as in-month, and the padding as not', () => {
    const cells = cellsFor();

    expect(cells.filter((cell) => cell.inMonth)).toHaveLength(30); // September
    expect(cells.filter((cell) => cell.inMonth).map((cell) => cell.day)).toEqual(
      Array.from({ length: 30 }, (_, i) => i + 1),
    );
    expect(cells.filter((cell) => !cell.inMonth).every((cell) => !cell.diet)).toBe(true);
  });

  it('reads a past day from the history snapshots', () => {
    const cell = cellFor('2026-09-03', {
      dietHistory: [history(1, '2026-09-03', 1)],
      waterHistory: [history(2, '2026-09-03', 0.5)],
      workoutDoneDates: new Set(['2026-09-03']),
      goalsHistory: [history(3, '2026-09-03', 0.75)],
    });

    expect(cell.diet).toBe(true);
    // Only a finished day counts as met — half a day's water is still a miss.
    expect(cell.water).toBe(false);
    expect(cell.workout).toBe(true);
    expect(cell.goalProgress).toBe(0.75);
  });

  it('leaves a day with no snapshot empty rather than at zero', () => {
    const cell = cellFor('2026-09-02');

    expect(cell.diet).toBe(false);
    expect(cell.goalProgress).toBeNull();
    expect(cell.isFuture).toBe(false);
  });

  it('takes today from the live figures, never from a stale snapshot', () => {
    const cell = cellFor(
      '2026-09-09',
      {
        ...NO_SOURCES,
        dietHistory: [history(1, '2026-09-09', 1)],
        goalsHistory: [history(2, '2026-09-09', 1)],
      },
      { diet: false, water: true, workout: false, goalProgress: 0.4 },
    );

    expect(cell.isToday).toBe(true);
    expect(cell.diet).toBe(false);
    expect(cell.water).toBe(true);
    expect(cell.goalProgress).toBe(0.4);
  });

  it('leaves days still to come empty', () => {
    const cell = cellFor('2026-09-10', {
      ...NO_SOURCES,
      goalsHistory: [history(1, '2026-09-10', 1)],
    });

    expect(cell.isFuture).toBe(true);
    expect(cell.goalProgress).toBeNull();
    expect(cell.workout).toBe(false);
  });

  it('has no today and no future days in a month that is already over', () => {
    const cells = cellsFor(NO_SOURCES, NOTHING_TODAY, new Date(2026, 7, 1)); // August

    expect(cells.some((cell) => cell.isToday)).toBe(false);
    expect(cells.filter((cell) => cell.inMonth).some((cell) => cell.isFuture)).toBe(false);
  });

  it('treats every day of a month still ahead as future', () => {
    const cells = cellsFor(NO_SOURCES, NOTHING_TODAY, new Date(2026, 9, 1)); // October

    expect(cells.filter((cell) => cell.inMonth).every((cell) => cell.isFuture)).toBe(true);
  });
});

describe('monthWeeks', () => {
  it('chunks the cells into rows of seven', () => {
    const weeks = monthWeeks(cellsFor());

    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks.flat()).toEqual(cellsFor());
  });
});

describe('month arithmetic', () => {
  it('steps between months without drifting on day-of-month', () => {
    expect(addMonths(new Date(2026, 0, 31), 1)).toEqual(new Date(2026, 1, 1));
    expect(addMonths(SEPTEMBER, -9)).toEqual(new Date(2025, 11, 1));
    expect(addMonths(SEPTEMBER, 4)).toEqual(new Date(2027, 0, 1));
  });

  it('starts a month from any day in it', () => {
    expect(startOfMonth(new Date(2026, 8, 23))).toEqual(SEPTEMBER);
  });

  it('tells months apart across years', () => {
    expect(isSameMonth(new Date(2026, 8, 30), SEPTEMBER)).toBe(true);
    expect(isSameMonth(new Date(2025, 8, 1), SEPTEMBER)).toBe(false);
  });
});
