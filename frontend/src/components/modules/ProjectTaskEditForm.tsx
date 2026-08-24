import type { Entry } from '@/api/types';
import { formatDateDisplay } from '@/lib/date';
import { taskDueDate } from '@/lib/tasks';
import { taskDescription } from '@/lib/projects';
import { colors, type ModuleAccentKey } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../ui/Button';
import { DueDatePicker } from '../ui/DueDatePicker';
import { ErrorBanner } from '../ui/ErrorBanner';
import { TextField } from '../ui/TextField';

export interface ProjectTaskEditValues {
  dueDate: string | null;
  description: string;
}

interface ProjectTaskEditFormProps {
  entry: Entry;
  onSubmit: (values: ProjectTaskEditValues) => Promise<void>;
  onCancel: () => void;
  submitError?: string | null;
  accent?: ModuleAccentKey;
}

export function ProjectTaskEditForm({ entry, onSubmit, onCancel, submitError, accent }: ProjectTaskEditFormProps) {
  const [dueDate, setDueDate] = useState<string | null>(taskDueDate(entry));
  const [description, setDescription] = useState(taskDescription(entry));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setSubmitting(true);
    try {
      await onSubmit({ dueDate, description });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View className="gap-4">
      <ErrorBanner message={submitError} />

      <View className="gap-2">
        <Text className="text-sm font-medium text-ink-muted">Due date</Text>
        {/* Clearing lives in the picker's own "No Date" row, so there's no Clear button here. */}
        <Pressable
          onPress={() => setPickerOpen(true)}
          className="flex-row items-center gap-2 rounded-md border border-border bg-surface px-3 py-2">
          <Ionicons name="calendar-outline" size={16} color={colors.inkMuted} />
          <Text className="text-sm text-ink">{dueDate ? formatDateDisplay(dueDate) : 'No due date'}</Text>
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

      <TextField
        label="Description"
        value={description}
        onChangeText={setDescription}
        placeholder="Add details…"
        multiline
        numberOfLines={4}
        className="min-h-24"
        textAlignVertical="top"
      />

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
