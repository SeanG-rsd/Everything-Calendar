// Date math behind the due-date picker: the quick "Today / Tomorrow / …" shortcuts
// and the Monday-first month grids its calendar scrolls through. Everything is built
// from local Date getters and handed back as 'YYYY-MM-DD' strings so a day picked
// here means the same day the rest of the app stores — see the note atop lib/date.ts.
import { formatDateOnly } from './date';

const DAY_MS = 24 * 60 * 60 * 1000;

export type QuickDateKey = 'today' | 'tomorrow' | 'weekend' | 'next-week';

export interface QuickDate {
  key: QuickDateKey;
  label: string;
  iso: string;
  /** Right-hand hint: a bare weekday while it's still inside the coming week, 'Mon Aug 31' beyond it. */
  hint: string;
}

/** Monday-first weekday index (Mon 0 … Sun 6), matching the M T W T F S S calendar header. */
export function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** Midnight-anchored copy, so arithmetic never carries a time-of-day across a DST boundary. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  const next = startOfDay(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function daysBetween(from: Date, to: Date): number {
  // Rounded, not truncated: a DST changeover makes one of these spans 23 or 25 hours.
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / DAY_MS);
}

/** 'Sat' while the weekday alone is unambiguous (within a week), 'Mon Aug 31' once it isn't. */
export function formatQuickHint(date: Date, from: Date): string {
  const away = daysBetween(from, date);
  if (away >= 0 && away < 7) return date.toLocaleDateString(undefined, { weekday: 'short' });
  return date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function quickDates(from: Date): QuickDate[] {
  const dow = weekdayIndex(from);

  function option(key: QuickDateKey, label: string, offset: number): QuickDate {
    const date = addDays(from, offset);
    return { key, label, iso: formatDateOnly(date), hint: formatQuickHint(date, from) };
  }

  const options = [option('today', 'Today', 0), option('tomorrow', 'Tomorrow', 1)];

  // "This weekend" means the Saturday ahead of you. Once the weekend has actually
  // started (Sat/Sun) it would point at today or eight days out, so it's dropped
  // rather than shown meaning something else.
  if (dow <= 4) options.push(option('weekend', 'This weekend', 5 - dow));

  // Next week is next Monday — a full 7 days out when today is already Monday.
  options.push(option('next-week', 'Next week', 7 - dow));

  return options;
}

export const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export interface CalendarMonth {
  year: number;
  /** 0-11, as Date reports it. */
  month: number;
  /** 'Aug 2026' — the sticky header above the grid. */
  label: string;
  /** 'Sep', or 'Jan 2027' once the year no longer matches the month the list opens on. */
  shortLabel: string;
  /** Six-or-fewer rows of seven, 'YYYY-MM-DD' per day and null for the leading/trailing padding. */
  weeks: (string | null)[][];
}

export function monthGrid(year: number, month: number): (string | null)[][] {
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (string | null)[] = Array(weekdayIndex(first)).fill(null);

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(formatDateOnly(new Date(year, month, day)));
  }
  while (cells.length % 7 !== 0) cells.push(null);

  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** `count` consecutive months starting at the one containing `start`. */
export function buildMonths(start: Date, count: number): CalendarMonth[] {
  const anchorYear = start.getFullYear();

  return Array.from({ length: count }, (_, offset) => {
    const first = new Date(start.getFullYear(), start.getMonth() + offset, 1);
    const year = first.getFullYear();
    const month = first.getMonth();
    return {
      year,
      month,
      label: first.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }),
      shortLabel:
        year === anchorYear
          ? first.toLocaleDateString(undefined, { month: 'short' })
          : first.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }),
      weeks: monthGrid(year, month),
    };
  });
}

/** Whole months from `from` to `to`, negative when `to` is earlier. */
export function monthsApart(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}
