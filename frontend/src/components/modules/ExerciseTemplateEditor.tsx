import type { Entry } from '@/api/types';
import { dayName, isDayPaused } from '@/lib/workoutDays';
import {
  describeTarget,
  emptyDraft,
  exerciseFromTemplate,
  templateTitle,
  toNumber,
  type ExerciseDraft,
} from '@/lib/workouts';
import { colors, moduleAccents, type ModuleAccentKey } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { inputBaseClassName } from '../ui/TextField';
import { ExerciseInputs, KindToggle } from './ExerciseInputs';

/** Sets and reps are what most strength exercises want; cardio starts blank. */
const EMPTY_DRAFT: ExerciseDraft = emptyDraft({ sets: '3', reps: '8' });

interface ExerciseTemplateEditorProps {
  /** The whole rotation in order, paused days included — they stay editable. */
  days: Entry[];
  templates: Entry[];
  onCreateExercise: (day: string, draft: ExerciseDraft) => Promise<void>;
  onDeleteExercise: (entry: Entry) => void;
  onCreateDay: (name: string) => Promise<void>;
  /** Moves a workout one slot earlier (-1) or later (1) in the rotation. */
  onMoveDay: (name: string, direction: -1 | 1) => void;
  onTogglePaused: (name: string) => void;
  onDeleteDay: (name: string) => void;
  accent: ModuleAccentKey;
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
  accent,
}: ExerciseTemplateEditorProps) {
  const [drafts, setDrafts] = useState<Record<string, ExerciseDraft>>({});
  const [newDayName, setNewDayName] = useState('');
  const [error, setError] = useState<string | null>(null);

  function draftFor(day: string): ExerciseDraft {
    return drafts[day] ?? EMPTY_DRAFT;
  }

  function updateDraft(day: string, patch: Partial<ExerciseDraft>) {
    setDrafts((prev) => ({ ...prev, [day]: { ...draftFor(day), ...patch } }));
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
    if (!draft.title.trim()) {
      setError('Give the exercise a name first.');
      return;
    }
    // Cardio needs no numbers at all — "go for a run" is a legitimate plan,
    // and the distance and time get filled in when the workout is logged.
    if (draft.exerciseKind === 'strength') {
      const sets = toNumber(draft.sets);
      const reps = toNumber(draft.reps);
      if (sets == null || sets <= 0 || reps == null || reps <= 0) {
        setError('A strength exercise needs sets and reps.');
        return;
      }
    }
    setError(null);
    try {
      await onCreateExercise(day, draft);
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
          const draft = draftFor(day);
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
                .map((t) => {
                  const target = describeTarget(exerciseFromTemplate(t));
                  return (
                    <View
                      key={t.id}
                      className="flex-row items-center justify-between rounded-md border border-border bg-surface p-2">
                      <Text className="flex-1 text-sm text-ink">
                        {templateTitle(t)}
                        {target != null && <Text className="text-xs text-ink-muted">{` (${target})`}</Text>}
                      </Text>
                      <Pressable onPress={() => onDeleteExercise(t)} hitSlop={8}>
                        <Text className="text-xs text-danger">Delete</Text>
                      </Pressable>
                    </View>
                  );
                })}
              {/* The name gets its own line: with a type toggle and up to five
                  number fields alongside it, nothing else fits on one. */}
              <View className="gap-2">
                <TextInput
                  className={`${inputBaseClassName} px-3 py-2`}
                  placeholderTextColor="#626B7A"
                  placeholder="Exercise name"
                  value={draft.title}
                  onChangeText={(text) => updateDraft(day, { title: text })}
                />
                <View className="flex-row items-center justify-between gap-2">
                  <KindToggle
                    value={draft.exerciseKind}
                    onChange={(kind) =>
                      updateDraft(day, {
                        exerciseKind: kind,
                        // The 3x8 that suits a lift would read as "3 x" intervals
                        // on the track, so each kind starts from its own default.
                        ...(kind === 'cardio' ? { sets: '', reps: '' } : { sets: '3', reps: '8' }),
                      })
                    }
                    accent={accent}
                  />
                  <Button variant="secondary" onPress={() => handleAddExercise(day)}>
                    Add
                  </Button>
                </View>
                <ExerciseInputs
                  draft={draft}
                  onChange={(patch) => updateDraft(day, patch)}
                  mode="target"
                />
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}
