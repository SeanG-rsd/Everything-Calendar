import { emptyDraft, exerciseFromDraft, type ExerciseDraft, type SessionExercise } from '@/lib/workouts';
import { colors, type ModuleAccentKey } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { NextFieldGroup, NextFieldInput, NextFieldScrollView } from '../ui/NextField';
import { inputBaseClassName } from '../ui/TextField';
import { ExerciseInputs, KindToggle } from './ExerciseInputs';

interface Row {
  /** Stable across removals, so pulling a row out doesn't shuffle inputs between rows. */
  id: number;
  draft: ExerciseDraft;
}

interface CustomWorkoutFormProps {
  onSubmit: (name: string, exercises: SessionExercise[]) => Promise<void>;
  onCancel: () => void;
  accent: ModuleAccentKey;
}

/**
 * Logs a workout that never went through the rotation — the exercises are typed
 * in as they were done rather than pulled from a day's template. Rendered inside
 * the caller's <Modal>, like ExerciseTemplateEditor.
 */
export function CustomWorkoutForm({ onSubmit, onCancel, accent }: CustomWorkoutFormProps) {
  const [name, setName] = useState('');
  const [rows, setRows] = useState<Row[]>([{ id: 0, draft: emptyDraft() }]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const nextId = useRef(1);

  function updateRow(id: number, patch: Partial<ExerciseDraft>) {
    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, draft: { ...row.draft, ...patch } } : row)),
    );
  }

  function addRow() {
    setRows((prev) => [...prev, { id: nextId.current++, draft: emptyDraft() }]);
  }

  function removeRow(id: number) {
    // Clearing the last row rather than dropping it — a form with no inputs at
    // all reads as broken, and there'd be nothing left to press but Cancel.
    setRows((prev) =>
      prev.length === 1
        ? [{ id: nextId.current++, draft: emptyDraft() }]
        : prev.filter((row) => row.id !== id),
    );
  }

  async function handleSubmit() {
    const exercises = rows
      .filter((row) => row.draft.title.trim() !== '')
      .map((row) => exerciseFromDraft(row.draft));
    if (exercises.length === 0) {
      setError('Name at least one exercise before logging this workout.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(name.trim(), exercises);
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {/* `shrink` + a capped height keeps a long workout from pushing the
          footer out of the card — same trick as the exercise editor. */}
      <NextFieldScrollView className="shrink" style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
        <View className="gap-4">
          <ErrorBanner message={error} />
          <NextFieldGroup>
            <View className="gap-1">
              <Text className="text-sm font-medium text-ink-muted">Workout name</Text>
              <NextFieldInput
                section={-1}
                place={0}
                className={`${inputBaseClassName} px-3 py-2`}
                placeholderTextColor="#626B7A"
                placeholder="e.g. Legs (optional)"
                value={name}
                onChangeText={setName}
              />
            </View>

            {rows.map((row, index) => (
              <View key={row.id} className="gap-2 border-t border-border-subtle pt-3">
                <View className="flex-row items-center gap-2">
                  <NextFieldInput
                    section={index}
                    place={-1}
                    className={`${inputBaseClassName} flex-1 px-3 py-2`}
                    placeholderTextColor="#626B7A"
                    placeholder={`Exercise ${index + 1}`}
                    value={row.draft.title}
                    onChangeText={(text) => updateRow(row.id, { title: text })}
                  />
                  <Pressable onPress={() => removeRow(row.id)} hitSlop={8}>
                    <Ionicons name="close" size={18} color={colors.inkMuted} />
                  </Pressable>
                </View>
                <KindToggle
                  value={row.draft.exerciseKind}
                  onChange={(kind) => updateRow(row.id, { exerciseKind: kind })}
                  accent={accent}
                />
                <ExerciseInputs
                  draft={row.draft}
                  onChange={(patch) => updateRow(row.id, patch)}
                  position={index}
                />
              </View>
            ))}
          </NextFieldGroup>

          <View className="flex-row">
            <Button variant="secondary" onPress={addRow}>
              Add exercise
            </Button>
          </View>
        </View>
      </NextFieldScrollView>
      <View className="mt-4 flex-row justify-end gap-2">
        <Button variant="secondary" onPress={onCancel}>
          Cancel
        </Button>
        <Button accent={accent} onPress={handleSubmit} disabled={submitting}>
          Log workout
        </Button>
      </View>
    </>
  );
}
