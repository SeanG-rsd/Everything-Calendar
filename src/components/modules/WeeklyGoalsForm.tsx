import type { WeeklyGoals } from '@/lib/weeklyWorkouts';
import type { ModuleAccentKey } from '@/theme/colors';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { TextField } from '../ui/TextField';

interface WeeklyGoalsFormProps {
  initial: WeeklyGoals;
  onSubmit: (goals: WeeklyGoals) => Promise<void>;
  onCancel: () => void;
  accent: ModuleAccentKey;
}

/** Null for anything that isn't a whole number of workouts. */
function readCount(text: string): number | null {
  return /^\d{1,2}$/.test(text.trim()) ? Number(text) : null;
}

export function WeeklyGoalsForm({ initial, onSubmit, onCancel, accent }: WeeklyGoalsFormProps) {
  const [gymText, setGymText] = useState(String(initial.gym));
  const [cardioText, setCardioText] = useState(String(initial.cardio));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const gym = readCount(gymText);
  const cardio = readCount(cardioText);

  async function handleSubmit() {
    if (gym == null || cardio == null) return;
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({ gym, cardio });
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View className="gap-4">
      <ErrorBanner message={error} />
      <TextField
        label="Gym workouts a week"
        accessibilityLabel="Gym workouts a week"
        value={gymText}
        onChangeText={setGymText}
        keyboardType="number-pad"
      />
      <TextField
        label="Cardio workouts a week"
        accessibilityLabel="Cardio workouts a week"
        value={cardioText}
        onChangeText={setCardioText}
        keyboardType="number-pad"
      />
      <Text className="text-xs text-ink-muted">Set either one to 0 to stop being reminded about it.</Text>
      <View className="flex-row justify-end gap-2">
        <Button variant="secondary" onPress={onCancel}>
          Cancel
        </Button>
        <Button accent={accent} onPress={handleSubmit} disabled={submitting || gym == null || cardio == null}>
          Save
        </Button>
      </View>
    </View>
  );
}
