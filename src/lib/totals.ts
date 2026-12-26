import type { Entry } from '@/api/types';

/**
 * A totals module's overall progress for the day: the mean of its metrics, or
 * null when it has none — which is what the weekly bar and the month grid draw
 * as "no data" rather than as 0%.
 */
export function overallProgress(metricEntries: Entry[]): number | null {
  if (metricEntries.length === 0) return null;
  return metricEntries.reduce((sum, entry) => sum + metricProgress(entry), 0) / metricEntries.length;
}

export function metricProgress(entry: Entry): number {
  const target = entry.payload.target;
  const current = entry.payload.current;
  if (typeof target !== 'number' || target <= 0 || typeof current !== 'number') return 0;
  return Math.max(0, Math.min(1, current / target));
}
