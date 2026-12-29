import type { Entry } from '@/api/types';
import { todayIso } from '@/lib/date';
import { taskColumnId, taskEffort } from '@/lib/projects';
import {
  formatDueTime,
  REPEATS,
  repeatLabel,
  taskDescription,
  taskDueDate,
  taskDueTime,
  taskPriority,
  taskRepeat,
  taskSubtasks,
  taskTitle,
  type Repeat,
} from '@/lib/tasks';
import { colors } from '@/theme/colors';
import { TASK_EFFORTS } from '@/theme/taskEffort';
import { TODO_PRIORITIES } from '@/theme/todoPriority';
import Ionicons from '@expo/vector-icons/Ionicons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Button } from '../ui/Button';
import { ConfirmDialogBody } from '../ui/ConfirmDialog';
import { DueDatePicker } from '../ui/DueDatePicker';
import { ErrorBanner } from '../ui/ErrorBanner';
import { DialogCard, FullScreenModal } from '../ui/Modal';
import { Chip } from './Chip';
import type { ColumnOption } from './QuickAddSheet';
import { dueLabel } from './TaskRow';

interface TaskDetailProps {
  entry: Entry;
  columns: ColumnOption[];
  /** Resolves once saved; the parent closes the page. */
  onSave: (payload: Record<string, unknown>, columnId: number | null) => Promise<void>;
  onDelete: () => Promise<void>;
}

/** Minutes ahead of the due time; null switches the reminder off. */
const REMINDERS: { value: number | null; label: string }[] = [
  { value: null, label: 'Off' },
  { value: 0, label: 'At time' },
  { value: 10, label: '10 min' },
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hour' },
];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="gap-2">
      <Text className="text-xs font-semibold text-ink-muted">{label}</Text>
      {children}
    </View>
  );
}

function timeToDate(time: string | null): Date {
  const date = new Date();
  if (time) {
    const [hours, minutes] = time.split(':').map(Number);
    date.setHours(hours, minutes, 0, 0);
  } else {
    date.setHours(date.getHours() + 1, 0, 0, 0);
  }
  return date;
}

function dateToTime(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function TaskDetail({ entry, columns, onSave, onDelete }: TaskDetailProps) {
  const [title, setTitle] = useState(taskTitle(entry));
  const [description, setDescription] = useState(taskDescription(entry));
  const [columnId, setColumnId] = useState<number | null>(
    columns.find((column) => column.id === taskColumnId(entry))?.id ?? null,
  );
  const [dueDate, setDueDate] = useState(taskDueDate(entry));
  const [dueTime, setDueTime] = useState(taskDueTime(entry));
  const [remindMinutes, setRemindMinutes] = useState<number | null>(
    entry.payload.remindMinutes === undefined ? 0 : (entry.payload.remindMinutes as number | null),
  );
  const [priority, setPriority] = useState(taskPriority(entry));
  const [effort, setEffort] = useState(taskEffort(entry));
  const [repeat, setRepeat] = useState<Repeat | null>(taskRepeat(entry));
  const [subtasks, setSubtasks] = useState(taskSubtasks(entry));
  const [newSubtask, setNewSubtask] = useState('');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [timePickerOpen, setTimePickerOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isProject = columns.some((column) => column.isProject && column.id === columnId);

  function withNewSubtask() {
    const text = newSubtask.trim();
    return text ? [...subtasks, { id: `${Date.now()}`, title: text, done: false }] : subtasks;
  }

  function addSubtask() {
    setSubtasks(withNewSubtask());
    setNewSubtask('');
  }

  function changeDate(next: string | null) {
    setDueDate(next);
    // Neither means anything without a day to hang off.
    if (!next) {
      setDueTime(null);
      setRepeat(null);
    }
  }

  function changeRepeat(next: Repeat | null) {
    setRepeat(next);
    if (next && !dueDate) setDueDate(todayIso());
  }

  function openTimePicker() {
    if (!dueDate) setDueDate(todayIso());
    if (!dueTime) setDueTime(dateToTime(timeToDate(null)));
    setTimePickerOpen((open) => Platform.OS === 'android' || !open);
  }

  function handleTimeChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') setTimePickerOpen(false);
    if (event.type === 'set' && selected) setDueTime(dateToTime(selected));
  }

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.');
    }
  }

  function save() {
    return run(() =>
      onSave(
        {
          ...entry.payload,
          title: title.trim() || taskTitle(entry),
          description: description.trim(),
          dueDate,
          dueTime,
          remindMinutes,
          priority,
          ...(isProject ? { effort } : {}),
          repeat,
          // Whatever's still in the "add" field counts: Done shouldn't throw it away.
          subtasks: withNewSubtask(),
        },
        columnId,
      ),
    );
  }

  return (
    <FullScreenModal
      title="Task"
      accent="tasks"
      onClose={save}
      overlay={
        confirmingDelete ? (
          <DialogCard title="Delete task" onClose={() => setConfirmingDelete(false)}>
            <ConfirmDialogBody
              message={`Delete "${taskTitle(entry)}"?`}
              confirmLabel="Delete"
              onConfirm={() => run(onDelete)}
              onCancel={() => setConfirmingDelete(false)}
            />
          </DialogCard>
        ) : null
      }>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-6 p-4 pb-12">
        <ErrorBanner message={error} />
        <View className="gap-2">
          <TextInput
            value={title}
            onChangeText={setTitle}
            multiline
            submitBehavior="blurAndSubmit"
            accessibilityLabel="Task name"
            placeholder="Task name"
            placeholderTextColor={colors.inkFaint}
            className="text-[20px] font-semibold text-ink"
          />
          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            accessibilityLabel="Description"
            placeholder="Description"
            placeholderTextColor={colors.inkFaint}
            className="text-[15px] text-ink-muted"
          />
        </View>

        <Field label="Subtasks">
          {subtasks.map((subtask) => (
            <View key={subtask.id} className="flex-row items-center gap-3 border-b border-border-subtle py-2">
              <Pressable
                hitSlop={10}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: subtask.done }}
                accessibilityLabel={subtask.title}
                onPress={() =>
                  setSubtasks((all) => all.map((s) => (s.id === subtask.id ? { ...s, done: !s.done } : s)))
                }>
                <Ionicons
                  name={subtask.done ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={colors.inkMuted}
                />
              </Pressable>
              <Text className={`flex-1 text-[15px] ${subtask.done ? 'text-ink-faint line-through' : 'text-ink'}`}>
                {subtask.title}
              </Text>
              <Pressable
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${subtask.title}`}
                onPress={() => setSubtasks((all) => all.filter((s) => s.id !== subtask.id))}>
                <Ionicons name="close" size={18} color={colors.inkFaint} />
              </Pressable>
            </View>
          ))}
          <View className="flex-row items-center gap-3">
            <Ionicons name="add" size={20} color={colors.inkFaint} />
            <TextInput
              value={newSubtask}
              onChangeText={setNewSubtask}
              onSubmitEditing={addSubtask}
              submitBehavior="submit"
              returnKeyType="done"
              placeholder="Add subtask"
              placeholderTextColor={colors.inkFaint}
              className="flex-1 py-2 text-[15px] text-ink"
            />
          </View>
        </Field>

        {columns.length > 1 && (
          <Field label="Column">
            <View className="flex-row flex-wrap gap-2">
              {columns.map((column) => (
                <Chip
                  key={column.id ?? 'general'}
                  label={column.name}
                  selected={column.id === columnId}
                  onPress={() => setColumnId(column.id)}
                />
              ))}
            </View>
          </Field>
        )}

        <Field label="Due">
          <View className="flex-row flex-wrap gap-2">
            <Chip
              icon="calendar-outline"
              label={dueDate ? dueLabel(dueDate, null) : 'Add date'}
              selected={dueDate != null}
              onPress={() => setDatePickerOpen(true)}
            />
            <Chip
              icon="time-outline"
              label={dueTime ? formatDueTime(dueTime) : 'Add time'}
              selected={dueTime != null}
              onPress={openTimePicker}
            />
            {dueTime && (
              <Chip
                label="Clear time"
                onPress={() => {
                  setDueTime(null);
                  setTimePickerOpen(false);
                }}
              />
            )}
          </View>
          {timePickerOpen && (
            <DateTimePicker
              value={timeToDate(dueTime)}
              mode="time"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              themeVariant="dark"
              onChange={handleTimeChange}
            />
          )}
        </Field>

        {dueTime && (
          <Field label="Remind me before">
            <View className="flex-row flex-wrap gap-2">
              {REMINDERS.map((option) => (
                <Chip
                  key={option.label}
                  label={option.label}
                  selected={remindMinutes === option.value}
                  onPress={() => setRemindMinutes(option.value)}
                />
              ))}
            </View>
          </Field>
        )}

        <Field label="Repeat">
          <View className="flex-row flex-wrap gap-2">
            <Chip label="Never" selected={repeat === null} onPress={() => changeRepeat(null)} />
            {REPEATS.map((option) => (
              <Chip
                key={option}
                label={repeatLabel(option, dueDate)}
                selected={repeat === option}
                onPress={() => changeRepeat(option)}
              />
            ))}
          </View>
        </Field>

        <Field label="Priority">
          <View className="flex-row gap-2">
            {TODO_PRIORITIES.map((option) => (
              <Chip
                key={option.label}
                icon={option.value ? 'flag' : 'flag-outline'}
                label={option.label}
                color={option.color}
                selected={priority === option.value}
                onPress={() => setPriority(option.value)}
              />
            ))}
          </View>
        </Field>

        {isProject && (
          <Field label="Effort">
            <View className="flex-row flex-wrap gap-2">
              {TASK_EFFORTS.map((option) => (
                <Chip
                  key={option.label}
                  label={option.label}
                  color={option.color}
                  selected={effort === option.value}
                  onPress={() => setEffort(option.value)}
                />
              ))}
            </View>
          </Field>
        )}

        <Button variant="secondary" onPress={() => setConfirmingDelete(true)}>
          Delete task
        </Button>
      </ScrollView>
      {datePickerOpen && (
        <DueDatePicker value={dueDate} onSelect={changeDate} onClose={() => setDatePickerOpen(false)} />
      )}
    </FullScreenModal>
  );
}
