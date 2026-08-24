import type { Entry } from '@/api/types';
import { formatDateDisplay } from '@/lib/date';
import { PRIORITY_LABELS, PRIORITIES, taskDueDate, taskPriority, type Priority } from '@/lib/tasks';
import { colors, type ModuleAccentKey } from '@/theme/colors';
import { priorityClassNames } from '@/theme/priorityClassNames';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../ui/Button';
import { DueDatePicker } from '../ui/DueDatePicker';
import { ErrorBanner } from '../ui/ErrorBanner';

export interface TaskEditValues {
  priority: Priority | null;
  dueDate: string | null;
}

interface TaskEditFormProps {
  entry: Entry;
  onSubmit: (values: TaskEditValues) => Promise<void>;
  onCancel: () => void;
  submitError?: string | null;
  accent?: ModuleAccentKey;
}

export function TaskEditForm({ entry, onSubmit, onCancel, submitError, accent }: TaskEditFormProps) {
  const [priority, setPriority] = useState<Priority | null>(taskPriority(entry));
  const [dueDate, setDueDate] = useState<string | null>(taskDueDate(entry));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setSubmitting(true);
    try {
      await onSubmit({ priority, dueDate });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View className="gap-4">
      <ErrorBanner message={submitError} />

      <View className="gap-2">
        <Text className="text-sm font-medium text-ink-muted">Priority</Text>
        <View className="flex-row gap-2">
          <Pressable
            onPress={() => setPriority(null)}
            className={`flex-1 items-center rounded-md border py-2 ${
              priority === null ? 'border-ink bg-surface-raised' : 'border-border bg-surface'
            }`}>
            <Text className="text-sm text-ink">None</Text>
          </Pressable>
          {PRIORITIES.map((level) => {
            const classes = priorityClassNames[level];
            const selected = priority === level;
            return (
              <Pressable
                key={level}
                onPress={() => setPriority(level)}
                className={`flex-1 items-center rounded-md border py-2 ${
                  selected ? `${classes.border} ${classes.bg}` : 'border-border bg-surface'
                }`}>
                <Text className={`text-sm ${selected ? classes.text : 'text-ink-muted'}`}>
                  {PRIORITY_LABELS[level]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View className="gap-2">
        <Text className="text-sm font-medium text-ink-muted">Due date</Text>
        {/* Clearing lives in the picker's own "No Date" row, so there's no Clear button here. */}
        <Pressable
          onPress={() => setPickerOpen(true)}
          className="flex-row items-center gap-2 rounded-md border border-border bg-surface px-3 py-2">
          <Ionicons name="calendar-outline" size={16} color={colors.inkMuted} />
          <Text className="text-sm text-ink">
            {dueDate ? formatDateDisplay(dueDate) : 'No due date'}
          </Text>
        </Pressable>
      </View>

      {pickerOpen && (
        <DueDatePicker
          value={dueDate}
          onSelect={setDueDate}
          onClose={() => setPickerOpen(false)}
          accent={accent}
        />
      )}

      <View className="flex-row justify-end gap-2">
        <Button variant="secondary" onPress={onCancel}>
          Cancel
        </Button>
        <Button accent={accent} onPress={handleSubmit} disabled={submitting}>
          Save
        </Button>
      </View>
    </View>
  );
}
