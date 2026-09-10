import type { Entry } from '@/api/types';
import { todayIso } from '../date';
import {
  compareTasks,
  dueDateProximity,
  generalName,
  isGeneralCollapsed,
  isPrefsEntry,
  isSectionCollapsed,
  isTaskOverdue,
  taskCountLabel,
  taskCounts,
  taskDueDate,
  taskPriority,
} from '../tasks';

function makeEntry(id: number, payload: Record<string, unknown>, status = 'active'): Entry {
  return {
    id,
    module_id: 1,
    status,
    payload,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

describe('taskPriority / taskDueDate', () => {
  it('reads valid priority values and ignores invalid ones', () => {
    expect(taskPriority(makeEntry(1, { priority: 'high' }))).toBe('high');
    expect(taskPriority(makeEntry(2, { priority: 'urgent' }))).toBeNull();
    expect(taskPriority(makeEntry(3, {}))).toBeNull();
  });

  it('reads a string dueDate and ignores anything else', () => {
    expect(taskDueDate(makeEntry(1, { dueDate: '2026-08-01' }))).toBe('2026-08-01');
    expect(taskDueDate(makeEntry(2, { dueDate: 12345 }))).toBeNull();
  });
});

describe('isTaskOverdue', () => {
  it('is true only for a past due date on a non-done task', () => {
    expect(isTaskOverdue(makeEntry(1, { dueDate: '2000-01-01' }))).toBe(true);
    expect(isTaskOverdue(makeEntry(2, { dueDate: '2000-01-01' }, 'done'))).toBe(false);
    expect(isTaskOverdue(makeEntry(3, { dueDate: '2999-01-01' }))).toBe(false);
    expect(isTaskOverdue(makeEntry(4, {}))).toBe(false);
  });
});

describe('dueDateProximity', () => {
  const today = '2026-09-04';

  it('buckets a date by how many days ahead of today it lands', () => {
    expect(dueDateProximity('2026-09-03', today)).toBe('overdue');
    expect(dueDateProximity('2026-09-04', today)).toBe('today');
    expect(dueDateProximity('2026-09-05', today)).toBe('tomorrow');
    expect(dueDateProximity('2026-09-06', today)).toBe('soon');
    // Seven days out is the last day still inside the week ahead; eight is past it.
    expect(dueDateProximity('2026-09-11', today)).toBe('soon');
    expect(dueDateProximity('2026-09-12', today)).toBe('later');
  });

  it('counts days across a month boundary rather than comparing calendar months', () => {
    expect(dueDateProximity('2026-10-01', '2026-09-30')).toBe('tomorrow');
    expect(dueDateProximity('2026-09-30', '2026-10-01')).toBe('overdue');
    expect(dueDateProximity('2026-10-05', '2026-09-30')).toBe('soon');
  });

  it('measures from today when no reference date is given', () => {
    expect(dueDateProximity(todayIso())).toBe('today');
  });
});

describe('compareTasks', () => {
  it('sorts higher priority before lower, and unprioritized last', () => {
    const low = makeEntry(1, { priority: 'low' });
    const high = makeEntry(2, { priority: 'high' });
    const none = makeEntry(3, {});
    const medium = makeEntry(4, { priority: 'medium' });

    expect([low, none, medium, high].sort(compareTasks)).toEqual([high, medium, low, none]);
  });

  it('breaks ties within the same priority by soonest due date first', () => {
    const later = makeEntry(1, { priority: 'high', dueDate: '2026-09-01' });
    const sooner = makeEntry(2, { priority: 'high', dueDate: '2026-08-01' });
    const undated = makeEntry(3, { priority: 'high' });

    expect([later, undated, sooner].sort(compareTasks)).toEqual([sooner, later, undated]);
  });

  it('falls back to id order when priority and due date are both equal/absent', () => {
    const a = makeEntry(2, {});
    const b = makeEntry(1, {});
    expect([a, b].sort(compareTasks)).toEqual([b, a]);
  });
});

describe('taskCounts / taskCountLabel', () => {
  const tasks = [
    makeEntry(1, { title: 'a' }),
    makeEntry(2, { title: 'b' }, 'done'),
    makeEntry(3, { title: 'c' }),
  ];

  it('counts open tasks apart from the total', () => {
    expect(taskCounts(tasks)).toEqual({ open: 2, total: 3 });
    expect(taskCounts([])).toEqual({ open: 0, total: 0 });
  });

  it('labels a section with just the total until something is done', () => {
    expect(taskCountLabel([makeEntry(1, {}), makeEntry(2, {})])).toBe('2');
    expect(taskCountLabel(tasks)).toBe('2/3');
    expect(taskCountLabel([makeEntry(1, {}, 'done')])).toBe('0/1');
  });
});

describe('isSectionCollapsed', () => {
  it('is true only for an explicit collapsed flag', () => {
    expect(isSectionCollapsed(makeEntry(1, { kind: 'section', collapsed: true }))).toBe(true);
    expect(isSectionCollapsed(makeEntry(2, { kind: 'section', collapsed: false }))).toBe(false);
    expect(isSectionCollapsed(makeEntry(3, { kind: 'section' }))).toBe(false);
  });
});

describe('the General group prefs', () => {
  it('picks the prefs entry out of a module, not a section or a task', () => {
    expect(isPrefsEntry(makeEntry(1, { kind: 'prefs' }))).toBe(true);
    expect(isPrefsEntry(makeEntry(2, { kind: 'section', name: 'Math' }))).toBe(false);
    expect(isPrefsEntry(makeEntry(3, { title: 'Buy milk' }))).toBe(false);
  });

  it('falls back to "General" until the group has been given a name', () => {
    expect(generalName(null)).toBe('General');
    expect(generalName(makeEntry(1, { kind: 'prefs' }))).toBe('General');
    expect(generalName(makeEntry(2, { kind: 'prefs', generalName: '  ' }))).toBe('General');
    expect(generalName(makeEntry(3, { kind: 'prefs', generalName: 'Errands' }))).toBe('Errands');
  });

  it('is expanded until collapsed', () => {
    expect(isGeneralCollapsed(null)).toBe(false);
    expect(isGeneralCollapsed(makeEntry(1, { kind: 'prefs' }))).toBe(false);
    expect(isGeneralCollapsed(makeEntry(2, { kind: 'prefs', generalCollapsed: true }))).toBe(true);
  });
});
