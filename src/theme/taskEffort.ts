import type { Effort } from '@/lib/projects';
import { colors } from './colors';

/** In the order the quick add chip steps through them. */
export const TASK_EFFORTS: { value: Effort | null; label: string; color: string }[] = [
  { value: 'easy', label: 'Easy', color: colors.progress.green },
  { value: 'medium', label: 'Medium', color: colors.progress.yellow },
  { value: 'hard', label: 'Hard', color: colors.progress.red },
  { value: null, label: 'None', color: colors.inkFaint },
];

export function effortOption(effort: Effort | null) {
  return TASK_EFFORTS.find((option) => option.value === effort)!;
}
