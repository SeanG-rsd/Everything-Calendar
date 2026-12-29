import type { Entry } from '@/api/types';
import { taskCounts } from '@/lib/tasks';
import { colors } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { TaskRow } from './TaskRow';

interface ColumnHeaderProps {
  name: string;
  tasks: Entry[];
  /** A button for the far end, if the column has one. */
  children?: ReactNode;
}

export function ColumnHeader({ name, tasks, children }: ColumnHeaderProps) {
  return (
    <View className="flex-row items-center gap-2 border-b border-border px-1 pb-2">
      <Text className="shrink text-[15px] font-semibold text-ink" numberOfLines={1}>
        {name}
      </Text>
      <Text className="flex-1 text-sm text-ink-faint">{taskCounts(tasks).open}</Text>
      {children}
    </View>
  );
}

interface ColumnTasksProps {
  tasks: Entry[];
  onAdd: () => void;
  onToggle: (task: Entry) => void;
  onOpen: (task: Entry) => void;
  onMenu: (task: Entry) => void;
}

/** A column's rows and its "Add task" line. Scrolling is the caller's, since a project's page already does. */
export function ColumnTasks({ tasks, onAdd, onToggle, onOpen, onMenu }: ColumnTasksProps) {
  return (
    <>
      {tasks.map((task) => (
        <TaskRow
          key={task.id}
          entry={task}
          onToggle={() => onToggle(task)}
          onPress={() => onOpen(task)}
          onLongPress={() => onMenu(task)}
        />
      ))}
      <Pressable
        onPress={onAdd}
        accessibilityRole="button"
        className="flex-row items-center gap-3 px-1 py-3 active:opacity-70">
        <Ionicons name="add" size={22} color={colors.inkMuted} />
        <Text className="text-[15px] text-ink-muted">Add task</Text>
      </Pressable>
    </>
  );
}
