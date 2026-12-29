import type { CardioActivity } from '@/lib/weeklyWorkouts';
import { emptyDraft, exerciseFromDraft, type SessionExercise } from '@/lib/workouts';
import type { ModuleAccentKey } from '@/theme/colors';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { NextFieldGroup } from '../ui/NextField';
import { ExerciseInputs } from './ExerciseInputs';

interface CardioLogFormProps {
  activity: CardioActivity;
  onSubmit: (exercise: SessionExercise) => Promise<void>;
  onCancel: () => void;
  accent: ModuleAccentKey;
}

/** Logs a cardio workout once it's done. Rendered inside the caller's <Modal>, like CustomWorkoutForm. */
export function CardioLogForm({ activity, onSubmit, onCancel, accent }: CardioLogFormProps) {
  const [draft, setDraft] = useState(() =>
    emptyDraft({ title: activity.name, exerciseKind: 'cardio', distanceUnit: activity.unit }),
  );
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(exerciseFromDraft(draft));
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View className="gap-4">
      <ErrorBanner message={error} />
      <NextFieldGroup>
        <ExerciseInputs draft={draft} onChange={(patch) => setDraft((prev) => ({ ...prev, ...patch }))} hideSets />
      </NextFieldGroup>
      <Text className="text-xs text-ink-muted">Distance and time are optional. It counts either way.</Text>
      <View className="flex-row justify-end gap-2">
        <Button variant="secondary" onPress={onCancel}>
          Cancel
        </Button>
        <Button accent={accent} onPress={handleSubmit} disabled={submitting}>
          Log cardio
        </Button>
      </View>
    </View>
  );
}
