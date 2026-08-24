import type { Entry } from '@/api/types';
import type { EntriesController } from '@/hooks/useEntries';
import { useModulesContext } from '@/modules/ModulesContext';
import { getModuleAccentKey } from '@/theme/moduleAccent';
import { moduleClassNames } from '@/theme/moduleClassNames';
import {
  dayName,
  findDayEntry,
  isDayPaused,
  listDayEntries,
  nextDayInRotation,
  nextDayOrder,
  reorderDays,
} from '@/lib/workoutDays';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Button } from '../ui/Button';
import { ConfirmDialog, ConfirmDialogBody } from '../ui/ConfirmDialog';
import { ErrorBanner } from '../ui/ErrorBanner';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/Spinner';
import { inputBaseClassName } from '../ui/TextField';
import { ExerciseTemplateEditor } from './ExerciseTemplateEditor';
import { ExerciseView } from './ExerciseView';

const MODULE_NAME = 'Daily Workout';
const accentKey = getModuleAccentKey(MODULE_NAME);
const accentClasses = moduleClassNames[accentKey];

export interface SessionExercise {
  title: string;
  targetSets: number;
  targetReps: number;
  actualSets: number | null;
  actualReps: number | null;
  weight: number | null;
}

function isTemplate(entry: Entry): boolean {
  return entry.payload.kind === 'template';
}

function isSession(entry: Entry): boolean {
  return entry.payload.kind === 'session';
}

function computeNextDay(entries: Entry[], days: string[], activeDays: string[]): string | null {
  const doneSessions = entries.filter((e) => isSession(e) && e.status === 'done');
  const latest =
    doneSessions.length === 0
      ? null
      : doneSessions.reduce((a, b) => (new Date(a.updated_at) > new Date(b.updated_at) ? a : b));
  const lastDay = typeof latest?.payload.day === 'string' ? latest.payload.day : null;
  return nextDayInRotation(days, activeDays, lastDay);
}

function getSessionExercises(entry: Entry): SessionExercise[] {
  return Array.isArray(entry.payload.exercises) ? (entry.payload.exercises as SessionExercise[]) : [];
}

interface WorkoutModuleViewProps {
  entries: EntriesController;
}

export function WorkoutModuleView({ entries: entriesController }: WorkoutModuleViewProps) {
  const { findByName, loading: modulesLoading, error: modulesError } = useModulesContext();
  const module = findByName(MODULE_NAME);

  const { entries, loading, error, create, update, remove } = entriesController;

  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [deleteSessionTarget, setDeleteSessionTarget] = useState<Entry | null>(null);
  const [viewSessionTarget, setViewSessionTarget] = useState<Entry | null>(null);
  const [deleteTemplateTarget, setDeleteTemplateTarget] = useState<Entry | null>(null);
  const [deleteDayTarget, setDeleteDayTarget] = useState<string | null>(null);

  const templates = entries.filter(isTemplate);
  const sessions = entries.filter(isSession);
  const activeSession = sessions.find((s) => s.status === 'active') ?? null;

  const [draftExercises, setDraftExercises] = useState<SessionExercise[]>([]);

  useEffect(() => {
    setDraftExercises(activeSession ? getSessionExercises(activeSession) : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession?.id, activeSession?.updated_at]);

  if (modulesLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Spinner />
      </View>
    );
  }

  if (modulesError || !module) {
    return (
      <View className="flex-1 gap-4 bg-background p-4">
        <ErrorBanner message={modulesError ?? `"${MODULE_NAME}" module isn't set up yet.`} />
      </View>
    );
  }

  const dayEntries = listDayEntries(entries);
  const days = dayEntries.map(dayName);
  const activeDays = dayEntries.filter((entry) => !isDayPaused(entry)).map(dayName);
  const nextDay = computeNextDay(entries, days, activeDays);
  const doneSessions = sessions
    .filter((s) => s.status === 'done')
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());

  async function handleCreateTemplate(day: string, title: string, targetSets: number, targetReps: number) {
    await create({ payload: { kind: 'template', day, title, targetSets, targetReps } });
  }

  async function handleDeleteTemplate() {
    if (!deleteTemplateTarget) return;
    setPageError(null);
    try {
      await remove(deleteTemplateTarget.id);
      setDeleteTemplateTarget(null);
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleCreateDay(name: string) {
    await create({ payload: { kind: 'day', name, sortOrder: nextDayOrder(entries) } });
  }

  async function handleTogglePaused(name: string) {
    const dayEntry = findDayEntry(entries, name);
    if (!dayEntry) return;
    setPageError(null);
    try {
      await update(dayEntry.id, { payload: { ...dayEntry.payload, paused: !isDayPaused(dayEntry) } });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleMoveDay(name: string, direction: -1 | 1) {
    const reordered = reorderDays(entries, name, direction);
    if (!reordered) return;
    setPageError(null);
    try {
      for (const { entry, sortOrder } of reordered) {
        if (entry.payload.sortOrder === sortOrder) continue;
        await update(entry.id, { payload: { ...entry.payload, sortOrder } });
      }
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleDeleteDay() {
    if (!deleteDayTarget) return;
    setPageError(null);
    try {
      for (const template of templates.filter((t) => t.payload.day === deleteDayTarget)) {
        await remove(template.id);
      }
      const dayEntry = findDayEntry(entries, deleteDayTarget);
      if (dayEntry) {
        await remove(dayEntry.id);
      }
      setDeleteDayTarget(null);
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleStartWorkout() {
    if (!nextDay) return;
    setPageError(null);
    const dayTemplates = templates.filter((t) => t.payload.day === nextDay);
    const exercises: SessionExercise[] = dayTemplates.map((t) => ({
      title: typeof t.payload.title === 'string' ? t.payload.title : 'Exercise',
      targetSets: typeof t.payload.targetSets === 'number' ? t.payload.targetSets : 0,
      targetReps: typeof t.payload.targetReps === 'number' ? t.payload.targetReps : 0,
      actualSets: null,
      actualReps: null,
      weight: null,
    }));
    try {
      await create({ status: 'active', payload: { kind: 'session', day: nextDay, exercises } });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  function updateDraft(index: number, field: 'actualSets' | 'actualReps' | 'weight', value: string) {
    setDraftExercises((prev) =>
      prev.map((ex, i) => (i === index ? { ...ex, [field]: value === '' ? null : Number(value) } : ex)),
    );
  }

  async function handleCompleteWorkout() {
    if (!activeSession) return;
    setPageError(null);
    try {
      await update(activeSession.id, {
        status: 'done',
        payload: { ...activeSession.payload, exercises: draftExercises },
      });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  async function handleDeleteSession() {
    if (!deleteSessionTarget) return;
    try {
      await remove(deleteSessionTarget.id);
      setDeleteSessionTarget(null);
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  // Exercise/day deletes are only reachable from inside the "Edit exercises"
  // modal, so they confirm *within* that modal — a nested RN Modal never
  // presents on iOS while another one is showing, which left both undeletable.
  const editorConfirm = deleteTemplateTarget
    ? {
        title: 'Delete exercise',
        message: `Delete "${
          typeof deleteTemplateTarget.payload.title === 'string'
            ? deleteTemplateTarget.payload.title
            : 'this exercise'
        }" from the template?`,
        confirmLabel: 'Delete',
        onConfirm: handleDeleteTemplate,
        onCancel: () => setDeleteTemplateTarget(null),
      }
    : deleteDayTarget
      ? {
          title: 'Remove workout',
          message: `Remove "${deleteDayTarget}" from your rotation? This also deletes its exercises.`,
          confirmLabel: 'Remove',
          onConfirm: handleDeleteDay,
          onCancel: () => setDeleteDayTarget(null),
        }
      : null;

  return (
    <View className="flex-1 bg-background p-4">
      <View className="mb-4 flex-row items-center justify-between">
        <Text className={`text-xl font-semibold ${accentClasses.text}`}>Workout</Text>
        <Button variant="secondary" onPress={() => setTemplateEditorOpen(true)}>
          Edit exercises
        </Button>
      </View>
      <ErrorBanner message={error} />
      <ErrorBanner message={pageError} />
      {loading ? (
        <Spinner />
      ) : (
        <ScrollView contentContainerClassName="gap-4">
          {activeSession ? (
            <View className="gap-3 rounded-md border border-border bg-surface p-3">
              <Text className="text-base font-semibold text-ink">
                {String(activeSession.payload.day)} Day — in progress
              </Text>
              {draftExercises.length === 0 ? (
                <Text className="text-sm text-ink-muted">
                  No exercises defined for this day yet — add some via "Edit exercises".
                </Text>
              ) : (
                draftExercises.map((ex, index) => (
                  <View key={index} className="gap-1 border-t border-border-subtle pt-2">
                    <Text className="text-sm font-medium text-ink">
                      {ex.title}{' '}
                      <Text className="text-xs text-ink-muted">
                        (target: {ex.targetSets}x{ex.targetReps})
                      </Text>
                    </Text>
                    <View className="flex-row gap-2">
                      <TextInput
                        className={`${inputBaseClassName} w-16 px-2 py-1.5 text-center`}
                        placeholderTextColor="#626B7A"
                        placeholder="Sets"
                        keyboardType="numeric"
                        value={ex.actualSets == null ? '' : String(ex.actualSets)}
                        onChangeText={(text) => updateDraft(index, 'actualSets', text)}
                      />
                      <TextInput
                        className={`${inputBaseClassName} w-16 px-2 py-1.5 text-center`}
                        placeholderTextColor="#626B7A"
                        placeholder="Reps"
                        keyboardType="numeric"
                        value={ex.actualReps == null ? '' : String(ex.actualReps)}
                        onChangeText={(text) => updateDraft(index, 'actualReps', text)}
                      />
                      <TextInput
                        className={`${inputBaseClassName} w-20 px-2 py-1.5 text-center`}
                        placeholderTextColor="#626B7A"
                        placeholder="Weight"
                        keyboardType="numeric"
                        value={ex.weight == null ? '' : String(ex.weight)}
                        onChangeText={(text) => updateDraft(index, 'weight', text)}
                      />
                    </View>
                  </View>
                ))
              )}
              <View className="flex-row justify-end gap-2 pt-2">
                <Button variant="danger" onPress={() => setDeleteSessionTarget(activeSession)}>
                  Discard
                </Button>
                <Button accent={accentKey} onPress={handleCompleteWorkout}>
                  Complete workout
                </Button>
              </View>
            </View>
          ) : nextDay ? (
            <View className="items-center gap-3 rounded-md border border-border bg-surface p-4">
              <Text className="text-sm text-ink-muted">Next up</Text>
              <Text className="text-2xl font-semibold text-ink">{nextDay} Day</Text>
              <Button accent={accentKey} onPress={handleStartWorkout}>{`Start ${nextDay} workout`}</Button>
            </View>
          ) : (
            <View className="items-center gap-3 rounded-md border border-border bg-surface p-4">
              <Text className="text-sm text-ink-muted">
                {days.length === 0
                  ? 'No workouts in your rotation yet — add one via "Edit exercises".'
                  : 'Every workout is paused — resume one via "Edit exercises".'}
              </Text>
            </View>
          )}

          {doneSessions.length > 0 && (
            <View className="gap-2">
              <Text className="text-sm font-semibold text-ink-muted">Recent workouts</Text>
              {doneSessions.map((session) => (
                <Pressable
                  key={session.id}
                  className="flex-row items-center justify-between rounded-md border border-border bg-surface p-3 active:bg-surface-raised"
                  onPress={() => setViewSessionTarget(session)}>
                  <Text className="text-sm text-ink">
                    {String(session.payload.day)} — {new Date(session.updated_at).toLocaleDateString()}
                  </Text>
                  <Pressable onPress={() => setDeleteSessionTarget(session)} hitSlop={8}>
                    <Text className="text-xs text-danger">Delete</Text>
                  </Pressable>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
      )}
      {templateEditorOpen && (
        <Modal
          title={editorConfirm?.title ?? 'Edit exercises'}
          onClose={editorConfirm ? editorConfirm.onCancel : () => setTemplateEditorOpen(false)}>
          {/* Hidden rather than unmounted while confirming, so the half-typed
              exercise/workout name in the editor survives the round trip. */}
          <View style={editorConfirm ? { display: 'none' } : undefined}>
            {/* `shrink` matters: RN defaults flexShrink to 0, so without it this
                keeps its full 420px and pushes the footer out of the capped card
                once the keyboard is up. */}
            <ScrollView className="shrink" style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
              <ExerciseTemplateEditor
                days={dayEntries}
                templates={templates}
                onCreateExercise={handleCreateTemplate}
                onDeleteExercise={(entry) => setDeleteTemplateTarget(entry)}
                onCreateDay={handleCreateDay}
                onMoveDay={handleMoveDay}
                onTogglePaused={handleTogglePaused}
                onDeleteDay={(name) => setDeleteDayTarget(name)}
              />
            </ScrollView>
            <View className="mt-4 flex-row justify-end">
              <Button variant="secondary" onPress={() => setTemplateEditorOpen(false)}>
                Done
              </Button>
            </View>
          </View>
          {editorConfirm && (
            <ConfirmDialogBody
              message={editorConfirm.message}
              confirmLabel={editorConfirm.confirmLabel}
              error={pageError}
              onConfirm={editorConfirm.onConfirm}
              onCancel={editorConfirm.onCancel}
            />
          )}
        </Modal>
      )}
      {viewSessionTarget && (
        <ExerciseView
          title={`${String(viewSessionTarget.payload.day)} Day — ${new Date(
            viewSessionTarget.updated_at,
          ).toLocaleDateString()}`}
          workout={getSessionExercises(viewSessionTarget)}
          onCancel={() => setViewSessionTarget(null)}
        />
      )}
      {deleteSessionTarget && (
        <ConfirmDialog
          title={deleteSessionTarget.status === 'active' ? 'Discard workout' : 'Delete workout'}
          message={`${deleteSessionTarget.status === 'active' ? 'Discard' : 'Delete'} this ${String(
            deleteSessionTarget.payload.day,
          )} Day workout?`}
          confirmLabel={deleteSessionTarget.status === 'active' ? 'Discard' : 'Delete'}
          onConfirm={handleDeleteSession}
          onCancel={() => setDeleteSessionTarget(null)}
        />
      )}
    </View>
  );
}
