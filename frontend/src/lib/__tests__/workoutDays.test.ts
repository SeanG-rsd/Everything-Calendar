import type { Entry } from '@/api/types';
import {
  dayName,
  findDayEntry,
  isDayEntry,
  isDayPaused,
  listDayEntries,
  nextDayInRotation,
  nextDayOrder,
  reorderDays,
} from '../workoutDays';

const listDayNames = (entries: Entry[]) => listDayEntries(entries).map(dayName);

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

describe('isDayEntry / dayName', () => {
  it('identifies only entries with payload.kind === "day"', () => {
    const template = makeEntry(1, { kind: 'template', day: 'Push', title: 'Bench Press' });
    const day = makeEntry(2, { kind: 'day', name: 'Push' });

    expect(isDayEntry(template)).toBe(false);
    expect(isDayEntry(day)).toBe(true);
  });

  it('falls back to a placeholder when name is missing', () => {
    expect(dayName(makeEntry(5, { kind: 'day' }))).toBe('Day #5');
  });
});

describe('isDayPaused', () => {
  it('treats days written before pausing existed as active', () => {
    expect(isDayPaused(makeEntry(1, { kind: 'day', name: 'Push' }))).toBe(false);
    expect(isDayPaused(makeEntry(2, { kind: 'day', name: 'Pull', paused: false }))).toBe(false);
    expect(isDayPaused(makeEntry(3, { kind: 'day', name: 'Legs', paused: true }))).toBe(true);
  });
});

describe('listDayEntries', () => {
  it('returns day names in creation (id) order, ignoring other entries', () => {
    const entries = [
      makeEntry(3, { kind: 'day', name: 'Legs' }),
      makeEntry(1, { kind: 'day', name: 'Push' }),
      makeEntry(2, { kind: 'template', day: 'Push', title: 'Bench Press' }),
      makeEntry(4, { kind: 'day', name: 'Pull' }),
    ];

    expect(listDayNames(entries)).toEqual(['Push', 'Legs', 'Pull']);
  });

  it('returns an empty array when there are no day entries', () => {
    expect(listDayNames([makeEntry(1, { kind: 'template', day: 'Push', title: 'Bench Press' })])).toEqual([]);
  });

  it('prefers an explicit sortOrder over creation order', () => {
    const entries = [
      makeEntry(1, { kind: 'day', name: 'Push', sortOrder: 2 }),
      makeEntry(2, { kind: 'day', name: 'Pull', sortOrder: 0 }),
      makeEntry(3, { kind: 'day', name: 'Legs', sortOrder: 1 }),
    ];

    expect(listDayNames(entries)).toEqual(['Pull', 'Legs', 'Push']);
  });
});

describe('nextDayOrder', () => {
  it('lands a new day after the last one in the rotation', () => {
    const entries = [
      makeEntry(1, { kind: 'day', name: 'Push', sortOrder: 2 }),
      makeEntry(2, { kind: 'day', name: 'Pull', sortOrder: 0 }),
    ];

    expect(nextDayOrder(entries)).toBe(3);
  });

  it('starts at 0 when the rotation is empty', () => {
    expect(nextDayOrder([makeEntry(1, { kind: 'template', day: 'Push' })])).toBe(0);
  });
});

describe('nextDayInRotation', () => {
  const days = ['Push', 'Pull', 'Legs'];

  it('starts at the top when nothing has been completed yet', () => {
    expect(nextDayInRotation(days, days, null)).toBe('Push');
  });

  it('advances one slot after the last completed day, wrapping around', () => {
    expect(nextDayInRotation(days, days, 'Push')).toBe('Pull');
    expect(nextDayInRotation(days, days, 'Legs')).toBe('Push');
  });

  it('skips paused days rather than restarting the cycle', () => {
    expect(nextDayInRotation(days, ['Push', 'Legs'], 'Push')).toBe('Legs');
  });

  it('keeps its place in the cycle when the last completed day is now paused', () => {
    expect(nextDayInRotation(days, ['Push', 'Legs'], 'Pull')).toBe('Legs');
  });

  it('returns null when every day is paused', () => {
    expect(nextDayInRotation(days, [], 'Push')).toBeNull();
  });

  it('falls back to the first active day when the last one left the rotation', () => {
    expect(nextDayInRotation(days, ['Pull', 'Legs'], 'Cardio')).toBe('Pull');
  });
});

describe('reorderDays', () => {
  const entries = [
    makeEntry(1, { kind: 'day', name: 'Push' }),
    makeEntry(2, { kind: 'day', name: 'Pull' }),
    makeEntry(3, { kind: 'day', name: 'Legs' }),
    makeEntry(4, { kind: 'template', day: 'Push', title: 'Bench Press' }),
  ];

  it('renumbers the whole rotation when moving a day later', () => {
    const result = reorderDays(entries, 'Push', 1);

    expect(result?.map(({ entry, sortOrder }) => [dayName(entry), sortOrder])).toEqual([
      ['Pull', 0],
      ['Push', 1],
      ['Legs', 2],
    ]);
  });

  it('renumbers the whole rotation when moving a day earlier', () => {
    const result = reorderDays(entries, 'Legs', -1);

    expect(result?.map(({ entry, sortOrder }) => [dayName(entry), sortOrder])).toEqual([
      ['Push', 0],
      ['Legs', 1],
      ['Pull', 2],
    ]);
  });

  it('returns null at either end of the rotation', () => {
    expect(reorderDays(entries, 'Push', -1)).toBeNull();
    expect(reorderDays(entries, 'Legs', 1)).toBeNull();
  });

  it('returns null for a day that is not in the rotation', () => {
    expect(reorderDays(entries, 'Cardio', 1)).toBeNull();
  });
});

describe('findDayEntry', () => {
  it('finds a day entry by name', () => {
    const push = makeEntry(1, { kind: 'day', name: 'Push' });
    const pull = makeEntry(2, { kind: 'day', name: 'Pull' });

    expect(findDayEntry([push, pull], 'Pull')).toBe(pull);
    expect(findDayEntry([push, pull], 'Legs')).toBeUndefined();
  });
});
