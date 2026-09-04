import { formatDateDisplay } from '@/lib/date';
import { dueDateProximity, type DueDateProximity } from '@/lib/tasks';
import { colors, moduleAccents } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text } from 'react-native';

interface DueDateChipProps {
  /** 'YYYY-MM-DD', or null for a task with no due date — which still shows, as "Add date". */
  dueDate: string | null;
  overdue?: boolean;
  onPress: () => void;
}

interface ToneSpec {
  text: string;
  border: string;
  /** Ionicons wants a raw value, so each tone carries its hex beside the classes. */
  icon: string;
}

// Broadly the hues the picker puts on its quick options (see DueDatePicker's
// QUICK_ICONS), so a date reads the same on the row as it did when it was picked.
// Tomorrow is the one deliberate departure: the picker's sun is the same yellow as
// the Medium priority pill sitting right next to this chip, so it steps to orange.
// Tailwind's JIT scanner needs literal class strings — hence the table, same
// reasoning as theme/moduleClassNames.ts.
const TONES: Record<DueDateProximity, ToneSpec> = {
  overdue: { text: 'text-danger', border: 'border-danger', icon: colors.danger.default },
  today: { text: 'text-progress-green', border: 'border-progress-green', icon: colors.progress.green },
  tomorrow: { text: 'text-progress-orange', border: 'border-progress-orange', icon: colors.progress.orange },
  soon: { text: 'text-module-goals', border: 'border-module-goals', icon: moduleAccents.goals.default },
  later: { text: 'text-ink-faint', border: 'border-border-subtle', icon: colors.inkFaint },
};

/**
 * `overdue` is the caller's verdict rather than the date's: a finished task keeps its
 * past date without the red (see isTaskOverdue in lib/tasks.ts), so a date that has
 * been and gone unflagged settles on the same grey an undated chip wears.
 */
function toneKey(dueDate: string | null, overdue: boolean): DueDateProximity {
  if (overdue) return 'overdue';
  if (!dueDate) return 'later';
  const proximity = dueDateProximity(dueDate);
  return proximity === 'overdue' ? 'later' : proximity;
}

/** The due date on a task row, tappable to open the picker without going through the edit form. */
export function DueDateChip({ dueDate, overdue = false, onPress }: DueDateChipProps) {
  const tone = TONES[toneKey(dueDate, overdue)];

  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      className={`flex-row items-center gap-1 self-start rounded border px-1.5 py-0.5 ${tone.border}`}>
      <Ionicons name="calendar-outline" size={11} color={tone.icon} />
      <Text className={`text-xs ${tone.text}`}>
        {dueDate ? formatDateDisplay(dueDate) : 'Add date'}
      </Text>
    </Pressable>
  );
}
