import { PRIORITY_LABELS, type Priority } from '@/lib/tasks';
import { colors } from '@/theme/colors';
import { priorityClassNames } from '@/theme/priorityClassNames';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text } from 'react-native';

interface PriorityChipProps {
  /** null for a task with no priority set — which still shows, as "Priority". */
  priority: Priority | null;
  onPress: () => void;
}

/**
 * The priority on a task row. Sits beside DueDateChip and behaves like it:
 * always present, tappable, and its unset state is an invitation rather than
 * a gap — which is what keeps the edit form reachable now that the task's
 * title is renamed in place instead of opening it.
 */
export function PriorityChip({ priority, onPress }: PriorityChipProps) {
  if (!priority) {
    return (
      <Pressable
        onPress={onPress}
        hitSlop={6}
        className="flex-row items-center gap-1 self-start rounded border border-border-subtle px-1.5 py-0.5">
        <Ionicons name="flag-outline" size={11} color={colors.inkFaint} />
        <Text className="text-xs text-ink-faint">Priority</Text>
      </Pressable>
    );
  }

  const classes = priorityClassNames[priority];
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      className={`self-start rounded px-1.5 py-0.5 ${classes.bg}`}>
      <Text className={`text-xs ${classes.text}`}>{PRIORITY_LABELS[priority]}</Text>
    </Pressable>
  );
}
