import type { Entry } from '@/api/types';
import { formatDateDisplay } from '@/lib/date';
import { taskEffort } from '@/lib/projects';
import {
  dueDateProximity,
  formatDueTime,
  isTaskOverdue,
  taskDescription,
  taskDueDate,
  taskDueTime,
  taskPriority,
  taskRepeat,
  taskSubtasks,
  taskTitle,
  type DueDateProximity,
} from '@/lib/tasks';
import { colors, moduleAccents } from '@/theme/colors';
import { effortOption } from '@/theme/taskEffort';
import { todoPriority } from '@/theme/todoPriority';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

const DATE_COLORS: Record<DueDateProximity, string> = {
  overdue: colors.danger.default,
  today: colors.progress.green,
  tomorrow: colors.progress.orange,
  soon: moduleAccents.goals.default,
  later: colors.inkMuted,
};

export function dueLabel(dueDate: string, dueTime: string | null): string {
  const proximity = dueDateProximity(dueDate);
  const day =
    proximity === 'today' ? 'Today' : proximity === 'tomorrow' ? 'Tomorrow' : formatDateDisplay(dueDate);
  return dueTime ? `${day} ${formatDueTime(dueTime)}` : day;
}

export function TaskCheckbox({ entry, onPress }: { entry: Entry; onPress: () => void }) {
  const done = entry.status === 'done';
  const priority = taskPriority(entry);
  const { color } = todoPriority(priority);
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={`Complete ${taskTitle(entry)}`}
      className="h-[22px] w-[22px] items-center justify-center rounded-full"
      style={{
        borderWidth: priority ? 2 : 1.5,
        borderColor: color,
        // A light wash of the priority colour, solid once it's done.
        backgroundColor: done ? color : priority ? `${color}26` : 'transparent',
      }}>
      {done && <Ionicons name="checkmark" size={14} color={colors.onAccent} />}
    </Pressable>
  );
}

interface TaskRowProps {
  entry: Entry;
  /** Named on the date-led lists, where the column isn't already obvious. */
  columnName?: string;
  onToggle: () => void;
  onPress: () => void;
  onLongPress: () => void;
}

export function TaskRow({ entry, columnName, onToggle, onPress, onLongPress }: TaskRowProps) {
  const done = entry.status === 'done';
  const description = taskDescription(entry);
  const dueDate = taskDueDate(entry);
  const subtasks = taskSubtasks(entry);
  const effort = taskEffort(entry);
  const effortColor = done ? colors.inkFaint : effortOption(effort).color;
  const dateColor =
    !dueDate || (done && !isTaskOverdue(entry)) ? colors.inkFaint : DATE_COLORS[dueDateProximity(dueDate)];

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      accessibilityHint="Opens the task. Hold to move it."
      className="flex-row gap-3 border-b border-border-subtle bg-background px-1 py-3 active:bg-surface">
      <TaskCheckbox entry={entry} onPress={onToggle} />
      <View className="flex-1 gap-1">
        <Text className={`text-[15px] leading-5 ${done ? 'text-ink-faint line-through' : 'text-ink'}`}>
          {taskTitle(entry)}
        </Text>
        {description !== '' && !done && (
          <Text className="text-xs text-ink-muted" numberOfLines={1}>
            {description}
          </Text>
        )}
        {(effort || dueDate || subtasks.length > 0 || columnName) && (
          <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
            {effort && (
              // Filled in, so its colour isn't read as the due date's beside it.
              <View className="rounded px-1.5 py-0.5" style={{ backgroundColor: `${effortColor}22` }}>
                <Text className="text-xs" style={{ color: effortColor }}>
                  {effortOption(effort).label}
                </Text>
              </View>
            )}
            {dueDate && (
              <View className="flex-row items-center gap-1">
                <Ionicons name="calendar-outline" size={12} color={dateColor} />
                <Text className="text-xs" style={{ color: dateColor }}>
                  {dueLabel(dueDate, taskDueTime(entry))}
                </Text>
                {taskRepeat(entry) && <Ionicons name="repeat" size={12} color={dateColor} />}
              </View>
            )}
            {subtasks.length > 0 && (
              <View className="flex-row items-center gap-1">
                <Ionicons name="git-branch-outline" size={12} color={colors.inkFaint} />
                <Text className="text-xs text-ink-faint">
                  {subtasks.filter((subtask) => subtask.done).length}/{subtasks.length}
                </Text>
              </View>
            )}
            {columnName && <Text className="ml-auto text-xs text-ink-faint"># {columnName}</Text>}
          </View>
        )}
      </View>
    </Pressable>
  );
}
