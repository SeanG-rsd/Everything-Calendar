import {
  addDays,
  buildMonths,
  daysBetween,
  formatQuickHint,
  monthGrid,
  monthsApart,
  quickDates,
  weekdayIndex,
} from '../quickDates';

// 2026-08-24 is a Monday, matching the calendar mock this picker was built from.
const MONDAY = new Date(2026, 7, 24);

describe('weekdayIndex', () => {
  it('counts from Monday, not Sunday', () => {
    expect(weekdayIndex(MONDAY)).toBe(0);
    expect(weekdayIndex(new Date(2026, 7, 29))).toBe(5); // Saturday
    expect(weekdayIndex(new Date(2026, 7, 30))).toBe(6); // Sunday
  });
});

describe('addDays / daysBetween', () => {
  it('rolls across a month boundary', () => {
    expect(addDays(MONDAY, 8)).toEqual(new Date(2026, 8, 1));
    expect(daysBetween(MONDAY, new Date(2026, 8, 1))).toBe(8);
  });

  it('drops any time-of-day rather than carrying it', () => {
    expect(addDays(new Date(2026, 7, 24, 23, 30), 1)).toEqual(new Date(2026, 7, 25));
  });

  it('is negative looking backwards', () => {
    expect(daysBetween(MONDAY, new Date(2026, 7, 20))).toBe(-4);
  });
});

describe('formatQuickHint', () => {
  it('names just the weekday inside the coming week', () => {
    expect(formatQuickHint(new Date(2026, 7, 29), MONDAY)).toBe('Sat');
  });

  it('adds the date once a bare weekday would be ambiguous', () => {
    // Next Monday is exactly 7 days out, where 'Mon' alone would read as today.
    expect(formatQuickHint(new Date(2026, 7, 31), MONDAY)).toBe('Mon, Aug 31');
  });
});

describe('quickDates', () => {
  it('offers today, tomorrow, the coming Saturday and next Monday', () => {
    expect(quickDates(MONDAY).map((option) => [option.key, option.iso])).toEqual([
      ['today', '2026-08-24'],
      ['tomorrow', '2026-08-25'],
      ['weekend', '2026-08-29'],
      ['next-week', '2026-08-31'],
    ]);
  });

  it('still points the weekend at Saturday later in the week', () => {
    const friday = new Date(2026, 7, 28);
    const weekend = quickDates(friday).find((option) => option.key === 'weekend');
    expect(weekend?.iso).toBe('2026-08-29');
  });

  it('drops the weekend option once the weekend has started', () => {
    for (const day of [new Date(2026, 7, 29), new Date(2026, 7, 30)]) {
      expect(quickDates(day).map((option) => option.key)).toEqual(['today', 'tomorrow', 'next-week']);
    }
  });

  it('keeps next week a full week out on a Monday, and tomorrow on a Sunday', () => {
    expect(quickDates(MONDAY).find((o) => o.key === 'next-week')?.iso).toBe('2026-08-31');
    expect(quickDates(new Date(2026, 7, 30)).find((o) => o.key === 'next-week')?.iso).toBe('2026-08-31');
  });
});

describe('monthGrid', () => {
  it('pads the first row so the 1st lands under its weekday', () => {
    // September 2026 starts on a Tuesday: one leading blank under Monday.
    const weeks = monthGrid(2026, 8);
    expect(weeks[0]).toEqual([null, '2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05', '2026-09-06']);
  });

  it('pads the last row and keeps every row seven wide', () => {
    const weeks = monthGrid(2026, 7);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks[weeks.length - 1]).toEqual(['2026-08-31', null, null, null, null, null, null]);
  });

  it('covers every day of a leap February exactly once', () => {
    const days = monthGrid(2028, 1).flat().filter(Boolean);
    expect(days).toHaveLength(29);
    expect(days[28]).toBe('2028-02-29');
  });
});

describe('buildMonths', () => {
  it('runs consecutively from the month containing the start date', () => {
    const months = buildMonths(MONDAY, 3);
    expect(months.map((m) => [m.year, m.month])).toEqual([
      [2026, 7],
      [2026, 8],
      [2026, 9],
    ]);
    expect(months[0].label).toBe('Aug 2026');
  });

  it('spells out the year in the inline label only after it changes', () => {
    const months = buildMonths(new Date(2026, 11, 1), 2);
    expect(months[0].shortLabel).toBe('Dec');
    expect(months[1].shortLabel).toBe('Jan 2027');
  });
});

describe('monthsApart', () => {
  it('counts whole months in both directions', () => {
    expect(monthsApart(MONDAY, new Date(2027, 1, 4))).toBe(6);
    expect(monthsApart(MONDAY, new Date(2026, 5, 30))).toBe(-2);
  });
});
