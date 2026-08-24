import type { Entry } from '@/api/types';

/**
 * A rotation "day" (e.g. "Push", "Back and Biceps") is a singleton-per-name
 * entry (payload.kind === 'day') living alongside a workout module's template
 * and session entries — same pattern as the goal entries in lib/goals.ts.
 * Rotation order is `payload.sortOrder`, falling back to entry id (creation
 * order) for days written before the rotation became reorderable.
 */
export function isDayEntry(entry: Entry): boolean {
  return entry.payload.kind === 'day';
}

export function dayName(entry: Entry): string {
  return typeof entry.payload.name === 'string' ? entry.payload.name : `Day #${entry.id}`;
}

export function dayOrder(entry: Entry): number {
  return typeof entry.payload.sortOrder === 'number' ? entry.payload.sortOrder : entry.id;
}

/**
 * A paused day keeps its slot and its exercises but is skipped when picking the
 * next workout — for taking something out of the rotation while an injury heals
 * without losing the template. Days written before pausing existed have no flag
 * and so read as active.
 */
export function isDayPaused(entry: Entry): boolean {
  return entry.payload.paused === true;
}

export function listDayEntries(entries: Entry[]): Entry[] {
  return entries
    .filter(isDayEntry)
    .slice()
    .sort((a, b) => dayOrder(a) - dayOrder(b));
}

/**
 * The day following `lastDay`, skipping paused ones. Walks the full rotation
 * rather than just the active subset so pausing a workout advances the cycle
 * past it instead of restarting from the top.
 */
export function nextDayInRotation(
  days: string[],
  activeDays: string[],
  lastDay: string | null,
): string | null {
  if (activeDays.length === 0) return null;

  const lastIndex = lastDay == null ? -1 : days.indexOf(lastDay);
  if (lastIndex === -1) return activeDays[0];

  for (let step = 1; step <= days.length; step++) {
    const candidate = days[(lastIndex + step) % days.length];
    if (activeDays.includes(candidate)) return candidate;
  }
  return null;
}

/** The sortOrder a newly added day needs to land at the end of the rotation. */
export function nextDayOrder(entries: Entry[]): number {
  const ordered = listDayEntries(entries);
  return ordered.length === 0 ? 0 : dayOrder(ordered[ordered.length - 1]) + 1;
}

/**
 * The whole rotation renumbered with `name` moved one slot earlier (-1) or
 * later (1), or null if it's already at that end. Callers must persist every
 * returned entry — writing only the swapped pair would leave the rotation
 * sorted by a mix of explicit sortOrder and fallback ids.
 */
export function reorderDays(
  entries: Entry[],
  name: string,
  direction: -1 | 1,
): { entry: Entry; sortOrder: number }[] | null {
  const ordered = listDayEntries(entries);
  const index = ordered.findIndex((entry) => dayName(entry) === name);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= ordered.length) return null;

  const moved = ordered.slice();
  [moved[index], moved[target]] = [moved[target], moved[index]];
  return moved.map((entry, sortOrder) => ({ entry, sortOrder }));
}

export function findDayEntry(entries: Entry[], name: string): Entry | undefined {
  return entries.find((entry) => isDayEntry(entry) && entry.payload.name === name);
}
