import { formatDateDisplay } from '@/lib/date';
import { colors } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text } from 'react-native';

interface DueDateChipProps {
  /** 'YYYY-MM-DD', or null for a task with no due date — which still shows, as "Add date". */
  dueDate: string | null;
  overdue?: boolean;
  onPress: () => void;
}

/** The due date on a task row, tappable to open the picker without going through the edit form. */
export function DueDateChip({ dueDate, overdue = false, onPress }: DueDateChipProps) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      className={`flex-row items-center gap-1 self-start rounded border px-1.5 py-0.5 ${
        overdue ? 'border-danger' : 'border-border-subtle'
      }`}>
      <Ionicons
        name="calendar-outline"
        size={11}
        color={overdue ? colors.danger.default : colors.inkFaint}
      />
      <Text className={`text-xs ${overdue ? 'text-danger' : 'text-ink-faint'}`}>
        {dueDate ? formatDateDisplay(dueDate) : 'Add date'}
      </Text>
    </Pressable>
  );
}
