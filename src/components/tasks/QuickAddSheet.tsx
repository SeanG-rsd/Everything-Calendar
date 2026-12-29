import type { Effort } from '@/lib/projects';
import { parseQuickAdd } from '@/lib/quickAdd';
import { repeatLabel, type Priority } from '@/lib/tasks';
import { colors } from '@/theme/colors';
import { effortOption, TASK_EFFORTS } from '@/theme/taskEffort';
import { TODO_PRIORITIES, todoPriority } from '@/theme/todoPriority';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { BottomSheet } from '../ui/BottomSheet';
import { DueDatePicker } from '../ui/DueDatePicker';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Chip } from './Chip';
import { dueLabel } from './TaskRow';

export interface ColumnOption {
  /** null is the board's first, section-less column. */
  id: number | null;
  name: string;
  /** Only a project's to-dos are labelled with their effort. */
  isProject: boolean;
}

interface QuickAddSheetProps {
  columns: ColumnOption[];
  initialColumnId: number | null;
  initialDueDate: string | null;
  onAdd: (payload: Record<string, unknown>, columnId: number | null) => Promise<void>;
  onClose: () => void;
}

export function QuickAddSheet({ columns, initialColumnId, initialDueDate, onAdd, onClose }: QuickAddSheetProps) {
  const [text, setText] = useState('');
  const [columnId, setColumnId] = useState(initialColumnId);
  // Undefined until picked by hand, so what's typed keeps driving them till then.
  const [pickedDate, setPickedDate] = useState<string | null | undefined>(undefined);
  const [pickedPriority, setPickedPriority] = useState<Priority | null | undefined>(undefined);
  const [effort, setEffort] = useState<Effort | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = parseQuickAdd(
    text,
    columns.flatMap((column) => (column.id == null ? [] : [{ id: column.id, name: column.name }])),
  );
  const dueDate = pickedDate !== undefined ? pickedDate : (parsed.dueDate ?? initialDueDate);
  const dueTime = dueDate ? parsed.dueTime : null;
  const repeat = dueDate ? parsed.repeat : null;
  const priority = pickedPriority !== undefined ? pickedPriority : parsed.priority;
  const targetColumnId = parsed.sectionId ?? columnId;
  const isProject = columns.some((column) => column.isProject && column.id === targetColumnId);
  const priorityOption = todoPriority(priority);
  const canAdd = parsed.title !== '' && !saving;

  function cyclePriority() {
    const index = TODO_PRIORITIES.indexOf(priorityOption);
    setPickedPriority(TODO_PRIORITIES[(index + 1) % TODO_PRIORITIES.length].value);
  }

  function cycleEffort() {
    const index = TASK_EFFORTS.indexOf(effortOption(effort));
    setEffort(TASK_EFFORTS[(index + 1) % TASK_EFFORTS.length].value);
  }

  async function handleAdd() {
    if (!canAdd) return;
    setSaving(true);
    setError(null);
    try {
      await onAdd(
        {
          title: parsed.title,
          ...(priority ? { priority } : {}),
          ...(dueDate ? { dueDate } : {}),
          ...(dueTime ? { dueTime } : {}),
          ...(repeat ? { repeat } : {}),
          ...(isProject && effort ? { effort } : {}),
        },
        targetColumnId,
      );
      // Stays open for the next one, in the same column.
      setText('');
      setPickedDate(undefined);
      setPickedPriority(undefined);
      setEffort(null);
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet onClose={onClose}>
      <View className="gap-3">
        <ErrorBanner message={error} />
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={handleAdd}
          submitBehavior="submit"
          autoFocus
          returnKeyType="done"
          placeholder="e.g. Call mom tomorrow 5pm p1"
          placeholderTextColor={colors.inkFaint}
          className="py-1 text-[17px] text-ink"
        />
        <View className="flex-row flex-wrap items-center gap-2">
          <Chip
            icon="calendar-outline"
            label={dueDate ? dueLabel(dueDate, dueTime) : 'Date'}
            color={dueDate ? colors.progress.green : undefined}
            selected={dueDate != null}
            onPress={() => setPickerOpen(true)}
          />
          <Chip
            icon={priority ? 'flag' : 'flag-outline'}
            label={priority ? priorityOption.label : 'Priority'}
            color={priority ? priorityOption.color : undefined}
            selected={priority != null}
            onPress={cyclePriority}
          />
          {isProject && (
            <Chip
              icon="hourglass-outline"
              label={effort ? effortOption(effort).label : 'Effort'}
              color={effort ? effortOption(effort).color : undefined}
              selected={effort != null}
              onPress={cycleEffort}
            />
          )}
          {repeat && (
            <View className="flex-row items-center gap-1">
              <Ionicons name="repeat" size={14} color={colors.inkMuted} />
              <Text className="text-[13px] text-ink-muted">{repeatLabel(repeat, dueDate)}</Text>
            </View>
          )}
        </View>
        <View className="flex-row items-center gap-3 border-t border-border-subtle pt-3">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            className="flex-1"
            contentContainerClassName="gap-2">
            {columns.length > 1 &&
              columns.map((column) => (
                <Chip
                  key={column.id ?? 'general'}
                  label={column.name}
                  selected={column.id === targetColumnId}
                  onPress={() => setColumnId(column.id)}
                />
              ))}
          </ScrollView>
          <Pressable
            onPress={handleAdd}
            disabled={!canAdd}
            accessibilityRole="button"
            accessibilityLabel="Add task"
            className={`h-10 w-10 items-center justify-center rounded-full bg-module-tasks ${canAdd ? '' : 'opacity-40'}`}>
            <Ionicons name="arrow-up" size={20} color={colors.onAccent} />
          </Pressable>
        </View>
      </View>
      {pickerOpen && (
        <DueDatePicker value={dueDate} onSelect={setPickedDate} onClose={() => setPickerOpen(false)} />
      )}
    </BottomSheet>
  );
}
