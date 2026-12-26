import type { Entry } from '@/api/types';
import { nextOccurrence, togglePatch } from '../tasks';

function task(payload: Record<string, unknown>, status = 'active'): Entry {
  return { id: 1, module_id: 1, status, payload, created_at: '', updated_at: '' };
}

describe('nextOccurrence', () => {
  it.each([
    ['day', '2027-01-06', '2027-01-06', '2027-01-07'],
    ['day', '2027-01-01', '2027-01-06', '2027-01-07'],
    ['weekday', '2027-01-08', '2027-01-08', '2027-01-11'],
    ['week', '2027-01-04', '2027-01-06', '2027-01-11'],
    ['week', '2027-01-11', '2027-01-06', '2027-01-18'],
    ['month', '2027-01-31', '2027-01-31', '2027-02-28'],
    ['month', '2027-01-31', '2027-03-01', '2027-03-31'],
    ['year', '2028-02-29', '2028-02-29', '2029-02-28'],
  ] as const)('%s from %s on %s is %s', (repeat, due, today, expected) => {
    expect(nextOccurrence(repeat, due, today)).toBe(expected);
  });
});

describe('togglePatch', () => {
  it('completes and reopens a one-off task', () => {
    expect(togglePatch(task({ title: 'a' }))).toEqual({ status: 'done' });
    expect(togglePatch(task({ title: 'a' }, 'done'))).toEqual({ status: 'active' });
  });

  it('rolls a repeating task forward with its subtasks reset', () => {
    const entry = task({ title: 'a', repeat: 'day', dueDate: '2027-01-06', subtasks: [{ id: 'x', title: 's', done: true }] });
    expect(togglePatch(entry, '2027-01-06')).toEqual({
      payload: {
        title: 'a', repeat: 'day', dueDate: '2027-01-07', lastCompleted: '2027-01-06',
        subtasks: [{ id: 'x', title: 's', done: false }],
      },
    });
  });
});
