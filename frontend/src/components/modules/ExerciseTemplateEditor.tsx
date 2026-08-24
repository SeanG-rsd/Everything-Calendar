import type { Entry } from '@/api/types';
import { dayName, isDayPaused } from '@/lib/workoutDays';
import { colors, moduleAccents } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { inputBaseClassName } from '../ui/TextField';

interface ExerciseDraft {
  title: string;
  sets: string;
  reps: string;
}

const EMPTY_DRAFT: ExerciseDraft = { title: '', sets: '3', reps: '8' };

interface ExerciseTemplateEditorProps {
  /** The whole rotation in order, paused days included — they stay editable. */
  days: Entry[];
  templates: Entry[];
  onCreateExercise: (day: string, title: string, targetSets: number, targetReps: number) => Promise<void>;
  onDeleteExercise: (entry: Entry) => void;
  onCreateDay: (name: string) => Promise<void>;
  /** Moves a workout one slot earlier (-1) or later (1) in the rotation. */
  onMoveDay: (name: string, direction: -1 | 1) => void;
  onTogglePaused: (name: string) => void;
  onDeleteDay: (name: string) => void;
}

function templateTitle(entry: Entry): string {
  return typeof entry.payload.title === 'string' ? entry.payload.title : `Exercise #${entry.id}`;
}

export function ExerciseTemplateEditor({
  days,
  templates,
  onCreateExercise,
  onDeleteExercise,
  onCreateDay,
  onMoveDay,
  onTogglePaused,
  onDeleteDay,
}: ExerciseTemplateEditorProps) {
  const [drafts, setDrafts] = useState<Record<string, ExerciseDraft>>({});
  const [newDayName, setNewDayName] = useState('');
  const [error, setError] = useState<string | null>(null);

  function draftFor(day: string): ExerciseDraft {
    return drafts[day] ?? EMPTY_DRAFT;
  }

  async function handleAddDay() {
    const name = newDayName.trim();
    if (!name) return;
    if (days.some((d) => dayName(d).toLowerCase() === name.toLowerCase())) {
      setError(`"${name}" is already in your rotation.`);
      return;
    }
    setError(null);
    try {
      await onCreateDay(name);
      setNewDayName('');
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleAddExercise(day: string) {
    const draft = draftFor(day);
    const sets = Number(draft.sets);
    const reps = Number(draft.reps);
    if (!draft.title.trim() || !Number.isFinite(sets) || sets <= 0 || !Number.isFinite(reps) || reps <= 0) {
      return;
    }
    setError(null);
    try {
      await onCreateExercise(day, draft.title.trim(), sets, reps);
      setDrafts((prev) => ({ ...prev, [day]: EMPTY_DRAFT }));
    } catch (err) {
      setError((err as Error).message ?? 'Something went wrong.');
    }
  }

  return (
    <View className="gap-5">
      <ErrorBanner message={error} />
      <View className="gap-2 border-b border-border-subtle pb-4">
        <Text className="text-sm font-semibold text-ink-muted">Add a workout</Text>
        <View className="flex-row gap-2">
          <TextInput
            className={`${inputBaseClassName} flex-1 px-3 py-2`}
            placeholderTextColor="#626B7A"
            placeholder="e.g. Back and Biceps"
            value={newDayName}
            onChangeText={setNewDayName}
          />
          <Button variant="secondary" onPress={handleAddDay}>
            Add workout
          </Button>
        </View>
      </View>
      {days.length === 0 ? (
        <Text className="text-sm text-ink-muted">No workouts in your rotation yet — add one above.</Text>
      ) : (
        days.map((dayEntry, index) => {
          const day = dayName(dayEntry);
          const paused = isDayPaused(dayEntry);
          return (
            <View key={day} className="gap-2">
              <View className="flex-row items-center justify-between">
                <Text
                  className={`flex-1 text-sm font-semibold ${paused ? 'text-ink-faint' : 'text-ink-muted'}`}>
                  {index + 1}. {day}
                  {paused ? <Text className="text-xs font-normal"> · paused</Text> : null}
                </Text>
                <View className="flex-row items-center gap-3">
                  <Pressable onPress={() => onMoveDay(day, -1)} disabled={index === 0} hitSlop={8}>
                    <Ionicons
                      name="chevron-up"
                      size={18}
                      color={index === 0 ? colors.border : colors.inkMuted}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => onMoveDay(day, 1)}
                    disabled={index === days.length - 1}
                    hitSlop={8}>
                    <Ionicons
                      name="chevron-down"
                      size={18}
                      color={index === days.length - 1 ? colors.border : colors.inkMuted}
                    />
                  </Pressable>
                  <Pressable onPress={() => onTogglePaused(day)} hitSlop={8}>
                    <Ionicons
                      name={paused ? 'play-circle-outline' : 'pause-circle-outline'}
                      size={20}
                      color={paused ? moduleAccents.workout.default : colors.inkMuted}
                    />
                  </Pressable>
                  <Pressable onPress={() => onDeleteDay(day)} hitSlop={8}>
                    <Text className="text-xs text-danger">Remove workout</Text>
                  </Pressable>
                </View>
              </View>
              {templates
                .filter((t) => t.payload.day === day)
                .map((t) => (
                  <View
                    key={t.id}
                    className="flex-row items-center justify-between rounded-md border border-border bg-surface p-2">
                    <Text className="flex-1 text-sm text-ink">
                      {templateTitle(t)}{' '}
                      <Text className="text-xs text-ink-muted">
                        ({String(t.payload.targetSets)}x{String(t.payload.targetReps)})
                      </Text>
                    </Text>
                    <Pressable onPress={() => onDeleteExercise(t)} hitSlop={8}>
                      <Text className="text-xs text-danger">Delete</Text>
                    </Pressable>
                  </View>
                ))}
              <View className="flex-row gap-2">
                <TextInput
                  className={`${inputBaseClassName} flex-1 px-3 py-2`}
                  placeholderTextColor="#626B7A"
                  placeholder="Exercise name"
                  value={draftFor(day).title}
                  onChangeText={(text) =>
                    setDrafts((prev) => ({ ...prev, [day]: { ...draftFor(day), title: text } }))
                  }
                />
                <TextInput
                  className={`${inputBaseClassName} w-14 px-2 py-2 text-center`}
                  placeholderTextColor="#626B7A"
                  placeholder="Sets"
                  keyboardType="numeric"
                  value={draftFor(day).sets}
                  onChangeText={(text) =>
                    setDrafts((prev) => ({ ...prev, [day]: { ...draftFor(day), sets: text } }))
                  }
                />
                <TextInput
                  className={`${inputBaseClassName} w-14 px-2 py-2 text-center`}
                  placeholderTextColor="#626B7A"
                  placeholder="Reps"
                  keyboardType="numeric"
                  value={draftFor(day).reps}
                  onChangeText={(text) =>
                    setDrafts((prev) => ({ ...prev, [day]: { ...draftFor(day), reps: text } }))
                  }
                />
                <Button variant="secondary" onPress={() => handleAddExercise(day)}>
                  Add
                </Button>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}
