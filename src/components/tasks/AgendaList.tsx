import type { Entry } from '@/api/types';
import { parseDateOnly } from '@/lib/date';
import { compareByDue, dueDateProximity, taskDueDate } from '@/lib/tasks';
import { colors } from '@/theme/colors';
import { BOTTOM_NAV_CLEARANCE } from '@/theme/layout';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef } from 'react';
import { Pressable, SectionList, Text, View } from 'react-native';
import ReanimatedSwipeable, {
  SwipeDirection,
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import { TaskRow } from './TaskRow';

interface AgendaListProps {
  mode: 'today' | 'upcoming';
  tasks: Entry[];
  columnName: (entry: Entry) => string;
  onToggle: (entry: Entry) => void;
  onOpen: (entry: Entry) => void;
  onMenu: (entry: Entry) => void;
  onReschedule: (entries: Entry[]) => void;
}

interface AgendaSection {
  key: string;
  title: string;
  overdue: boolean;
  data: Entry[];
}

function dayTitle(iso: string): string {
  const day = parseDateOnly(iso).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const proximity = dueDateProximity(iso);
  if (proximity === 'today') return `Today · ${day}`;
  return proximity === 'tomorrow' ? `Tomorrow · ${day}` : day;
}

function buildSections(mode: AgendaListProps['mode'], tasks: Entry[]): AgendaSection[] {
  const open = tasks.filter((task) => task.status !== 'done' && taskDueDate(task) != null).sort(compareByDue);
  const sections = new Map<string, AgendaSection>();
  for (const task of open) {
    const date = taskDueDate(task)!;
    const proximity = dueDateProximity(date);
    const isNow = proximity === 'overdue' || proximity === 'today';
    if (isNow !== (mode === 'today')) continue;

    const overdue = proximity === 'overdue';
    const key = overdue ? 'overdue' : date;
    const section = sections.get(key) ?? { key, title: overdue ? 'Overdue' : dayTitle(date), overdue, data: [] };
    section.data.push(task);
    sections.set(key, section);
  }
  return [...sections.values()];
}

function SwipeAction({ side }: { side: 'complete' | 'schedule' }) {
  const complete = side === 'complete';
  return (
    <View
      className={`flex-1 justify-center px-5 ${complete ? 'items-start bg-progress-green' : 'items-end bg-progress-orange'}`}>
      <Ionicons name={complete ? 'checkmark' : 'calendar-outline'} size={22} color={colors.onAccent} />
    </View>
  );
}

function SwipeableTask({ children, onComplete, onReschedule }: {
  children: React.ReactNode;
  onComplete: () => void;
  onReschedule: () => void;
}) {
  const ref = useRef<SwipeableMethods>(null);
  return (
    <ReanimatedSwipeable
      ref={ref}
      friction={1.5}
      leftThreshold={72}
      rightThreshold={72}
      renderLeftActions={() => <SwipeAction side="complete" />}
      renderRightActions={() => <SwipeAction side="schedule" />}
      onSwipeableOpen={(direction) => {
        // Closed either way: a repeating task stays on the list, and a cancelled
        // reschedule leaves the row right where it was.
        ref.current?.close();
        if (direction === SwipeDirection.RIGHT) onComplete();
        else onReschedule();
      }}>
      {children}
    </ReanimatedSwipeable>
  );
}

/** Today and Upcoming: every column's dated tasks, by day. Swipe right to complete, left to reschedule. */
export function AgendaList({ mode, tasks, columnName, onToggle, onOpen, onMenu, onReschedule }: AgendaListProps) {
  const sections = buildSections(mode, tasks);

  return (
    <SectionList
      sections={sections}
      keyExtractor={(item) => String(item.id)}
      stickySectionHeadersEnabled={false}
      contentContainerClassName={`px-4 ${BOTTOM_NAV_CLEARANCE}`}
      ListEmptyComponent={
        <View className="items-center gap-2 pt-24">
          <Ionicons name="checkmark-done-outline" size={36} color={colors.inkFaint} />
          <Text className="text-[15px] text-ink-muted">
            {mode === 'today' ? 'Nothing due today.' : 'Nothing scheduled ahead.'}
          </Text>
        </View>
      }
      renderSectionHeader={({ section }) => (
        <View className="flex-row items-center justify-between border-b border-border-subtle pb-2 pt-5">
          <Text className={`text-sm font-semibold ${section.overdue ? 'text-danger' : 'text-ink'}`}>
            {section.title}
          </Text>
          {section.overdue && (
            <Pressable onPress={() => onReschedule(section.data)} hitSlop={10} accessibilityRole="button">
              <Text className="text-sm font-medium text-module-tasks">Reschedule</Text>
            </Pressable>
          )}
        </View>
      )}
      renderItem={({ item }) => (
        <SwipeableTask onComplete={() => onToggle(item)} onReschedule={() => onReschedule([item])}>
          <TaskRow
            entry={item}
            columnName={columnName(item)}
            onToggle={() => onToggle(item)}
            onPress={() => onOpen(item)}
            onLongPress={() => onMenu(item)}
          />
        </SwipeableTask>
      )}
    />
  );
}
