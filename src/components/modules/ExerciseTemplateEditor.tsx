import type { Entry } from '@/api/types';
import { dayName, isDayPaused } from '@/lib/workoutDays';
import { draftFromTemplate, emptyDraft, templateTitle, type ExerciseDraft } from '@/lib/workouts';
import { colors, moduleAccents, type ModuleAccentKey } from '@/theme/colors';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '../ui/Button';
import { ErrorBanner } from '../ui/ErrorBanner';
import { NextFieldGroup } from '../ui/NextField';
import { inputBaseClassName } from '../ui/TextField';
import { ExerciseInputs, KindToggle } from './ExerciseInputs';

const EMPTY_DRAFT: ExerciseDraft = emptyDraft();

/**
 * Three sets of eight, the plan most lifts start from. It's only a starting
 * point: the new exercise's card is right there to change it. Cardio starts
 * blank — "go for a run" is a plan too.
 */
const NEW_STRENGTH_PLAN = Array.from({ length: 3 }, () => ({ reps: '8', weight: '' }));

/** How long typing has to pause before an edit to an exercise saves itself. */
const SAVE_DELAY_MS = 600;

interface PendingSave {
  entry: Entry;
  draft: ExerciseDraft;
  timer: ReturnType<typeof setTimeout>;
}

interface ExerciseTemplateEditorProps {
  /** The whole rotation in order, paused days included — they stay editable. */
  days: Entry[];
  templates: Entry[];
  onCreateExercise: (day: string, draft: ExerciseDraft) => Promise<void>;
  onUpdateExercise: (entry: Entry, draft: ExerciseDraft) => Promise<void>;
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
  onUpdateExercise,
  onDeleteExercise,
  onCreateDay,
  onMoveDay,
  onTogglePaused,
  onDeleteDay,
  accent,
}: ExerciseTemplateEditorProps) {
  /** The "add an exercise" form under each workout, keyed by workout name. */
  const [drafts, setDrafts] = useState<Record<string, ExerciseDraft>>({});
  /**
   * Exercises already in the rotation are edited in place, keyed by entry id.
   * These stay the source of truth once touched, so a save landing mid-typing
   * can't pull the fields back to what was just saved.
   */
  const [edits, setEdits] = useState<Record<number, ExerciseDraft>>({});
  const pendingSaves = useRef(new Map<number, PendingSave>());
  const [newDayName, setNewDayName] = useState('');
  const [error, setError] = useState<string | null>(null);

  function draftFor(day: string): ExerciseDraft {
    return drafts[day] ?? EMPTY_DRAFT;
  }

  function updateDraft(day: string, patch: Partial<ExerciseDraft>) {
    setDrafts((prev) => ({ ...prev, [day]: { ...draftFor(day), ...patch } }));
  }

  function save(entry: Entry, draft: ExerciseDraft) {
    onUpdateExercise(entry, draft).catch((err) =>
      setError((err as Error).message ?? 'Something went wrong.'),
    );
  }

  function editExercise(entry: Entry, patch: Partial<ExerciseDraft>) {
    const draft = { ...(edits[entry.id] ?? draftFromTemplate(entry)), ...patch };
    setEdits((prev) => ({ ...prev, [entry.id]: draft }));
    const pending = pendingSaves.current.get(entry.id);
    if (pending) clearTimeout(pending.timer);
    const timer = setTimeout(() => {
      pendingSaves.current.delete(entry.id);
      save(entry, draft);
    }, SAVE_DELAY_MS);
    pendingSaves.current.set(entry.id, { entry, draft, timer });
  }

  /** Saves every edit still waiting out its delay, right now. */
  function flushSaves() {
    for (const { entry, draft, timer } of pendingSaves.current.values()) {
      clearTimeout(timer);
      save(entry, draft);
    }
    pendingSaves.current.clear();
  }

  // Closing the editor straight after typing still saves what was typed.
  const flushOnClose = useRef(flushSaves);
  useEffect(() => {
    flushOnClose.current = flushSaves;
  });
  useEffect(() => () => flushOnClose.current(), []);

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
    setError(null);
    try {
      await onCreateExercise(
        day,
        draft.exerciseKind === 'cardio' ? draft : { ...draft, setLines: NEW_STRENGTH_PLAN },
      );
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
                  <Pressable
                    onPress={() => {
                      flushSaves();
                      onDeleteDay(day);
                    }}
                    hitSlop={8}>
                    <Text className="text-xs text-danger">Remove workout</Text>
                  </Pressable>
                </View>
              </View>
              {/* A group each, so Next stops at the end of one workout instead of editing the one below. */}
              <NextFieldGroup>
                {templates
                  .filter((t) => t.payload.day === day)
                  .map((t, position) => (
                    <View key={t.id} className="gap-3 rounded-md border border-border bg-surface p-3">
                      <View className="flex-row items-center justify-between gap-2">
                        <Text className="flex-1 text-sm font-semibold text-ink">{templateTitle(t)}</Text>
                        <Pressable
                          onPress={() => {
                            flushSaves();
                            onDeleteExercise(t);
                          }}
                          hitSlop={8}>
                          <Text className="text-xs text-danger">Delete</Text>
                        </Pressable>
                      </View>
                      <ExerciseInputs
                        draft={edits[t.id] ?? draftFromTemplate(t)}
                        onChange={(patch) => editExercise(t, patch)}
                        position={position}
                      />
                    </View>
                  ))}
              </NextFieldGroup>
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
                    onChange={(kind) => updateDraft(day, { exerciseKind: kind })}
                    accent={accent}
                  />
                  <Button variant="secondary" onPress={() => handleAddExercise(day)}>
                    Add exercise
                  </Button>
                </View>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}
