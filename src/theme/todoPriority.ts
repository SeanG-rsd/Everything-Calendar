import type { Priority } from '@/lib/tasks';
import { colors, moduleAccents } from './colors';

/** The board's own P1–P4 scale: red, orange, blue, none. Project tasks keep theme/priorityClassNames.ts. */
export const TODO_PRIORITIES: { value: Priority | null; label: string; color: string }[] = [
  { value: 'high', label: 'P1', color: colors.priority.high.default },
  { value: 'medium', label: 'P2', color: colors.progress.orange },
  { value: 'low', label: 'P3', color: moduleAccents.tasks.default },
  { value: null, label: 'P4', color: colors.inkFaint },
];

export function todoPriority(priority: Priority | null) {
  return TODO_PRIORITIES.find((option) => option.value === priority)!;
}
