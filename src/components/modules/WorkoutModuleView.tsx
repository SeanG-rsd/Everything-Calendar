import type { Entry } from '@/api/types';
import type { EntriesController } from '@/hooks/useEntries';
import { useModulesContext } from '@/modules/ModulesContext';
import { BOTTOM_NAV_CLEARANCE } from '@/theme/layout';
import { colors } from '@/theme/colors';
import { getModuleAccentKey } from '@/theme/moduleAccent';
import { moduleClassNames } from '@/theme/moduleClassNames';
import {
  CARDIO_ACTIVITIES,
  cardioSessionPayload,
  describeCardio,
  findWeeklyGoalsEntry,
  weeklyGoals,
  weekProgress,
  workoutType,
  type CardioActivity,
  type WeeklyGoals,
  type WorkoutType,
} from '@/lib/weeklyWorkouts';
import {
  dayName,
  findDayEntry,
  isDayPaused,
  listDayEntries,
  nextDayOrder,
  reorderDays,
} from '@/lib/workoutDays';
import {
  computeNextDay,
  describeTarget,
  draftFromExercise,
  exerciseFromDraft,
  exerciseFromTemplate,
  isSessionEntry,
  sessionExercises,
  sessionLabel,
  templatePayloadFromDraft,
  type ExerciseDraft,
  type SessionExercise,
} from '@/lib/workouts';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '../ui/Button';
import { ConfirmDialog, ConfirmDialogBody } from '../ui/ConfirmDialog';
import { ErrorBanner } from '../ui/ErrorBanner';
import { DialogCard, FullScreenModal, Modal } from '../ui/Modal';
import { NextFieldGroup, NextFieldScrollView } from '../ui/NextField';
import { Spinner } from '../ui/Spinner';
import { CardioLogForm } from './CardioLogForm';
import { CustomWorkoutForm } from './CustomWorkoutForm';
import { ExerciseInputs } from './ExerciseInputs';
import { ExerciseTemplateEditor } from './ExerciseTemplateEditor';
import { ExerciseView } from './ExerciseView';
import { WeeklyGoalsForm } from './WeeklyGoalsForm';
import { WeeklyWorkoutCard } from './WeeklyWorkoutCard';
import { WorkoutPicker } from './WorkoutPicker';

const MODULE_NAME = 'Daily Workout';
const accentKey = getModuleAccentKey(MODULE_NAME);
const accentClasses = moduleClassNames[accentKey];

function isTemplate(entry: Entry): boolean {
  return entry.payload.kind === 'template';
}

interface WorkoutModuleViewProps {
  entries: EntriesController;
}

export function WorkoutModuleView({ entries: entriesController }: WorkoutModuleViewProps) {
  const { findByName, loading: modulesLoading, error: modulesError } = useModulesContext();
  const module = findByName(MODULE_NAME);

  const { entries, loading, error, create, update, remove } = entriesController;

  const [type, setType] = useState<WorkoutType>('gym');
  const [cardioTarget, setCardioTarget] = useState<CardioActivity | null>(null);
  const [goalsFormOpen, setGoalsFormOpen] = useState(false);
  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [deleteSessionTarget, setDeleteSessionTarget] = useState<Entry | null>(null);
  const [viewSessionTarget, setViewSessionTarget] = useState<Entry | null>(null);
  const [deleteTemplateTarget, setDeleteTemplateTarget] = useState<Entry | null>(null);
  const [deleteDayTarget, setDeleteDayTarget] = useState<string | null>(null);
  const [customWorkoutOpen, setCustomWorkoutOpen] = useState(false);
  const [workoutPickerOpen, setWorkoutPickerOpen] = useState(false);

  const templates = entries.filter(isTemplate);
  const sessions = entries.filter(isSessionEntry);
  const activeSession = sessions.find((s) => s.status === 'active') ?? null;
  // What the session was started with, kept alongside the edits: the drafts
  // hold only what's been typed, and completing the workout has to write the
  // template's targets back out with it.
  const activeExercises = activeSession ? sessionExercises(activeSession) : [];

  const [draftExercises, setDraftExercises] = useState<ExerciseDraft[]>([]);

  useEffect(() => {
    setDraftExercises(activeSession ? sessionExercises(activeSession).map(draftFromExercise) : []);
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
    .filter((s) => s.status === 'done' && workoutType(s) === type)
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());

  async function handleCreateTemplate(day: string, draft: ExerciseDraft) {
    await create({ payload: templatePayloadFromDraft(day, draft) });
  }

  /**
   * Also reports to the page, not just the editor: the editor saves its last
   * edits as it closes, when there's no editor left to show a failure in.
   */
  async function handleUpdateTemplate(entry: Entry, draft: ExerciseDraft) {
    const day = typeof entry.payload.day === 'string' ? entry.payload.day : '';
    try {
      await update(entry.id, { payload: templatePayloadFromDraft(day, draft) });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
      throw err;
    }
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

  /**
   * Starts `day` from its template. Anything other than the suggested day is
   * flagged off-cycle, a one-off that leaves the rotation where it was: doing
   * Legs in place of the suggested Push leaves Push next up.
   */
  async function handleStartWorkout(day: string) {
    setWorkoutPickerOpen(false);
    setPageError(null);
    const exercises: SessionExercise[] = templates
      .filter((t) => t.payload.day === day)
      .map(exerciseFromTemplate);
    const offCycle = day !== nextDay;
    try {
      await create({
        status: 'active',
        payload: { kind: 'session', day, exercises, ...(offCycle ? { offCycle: true } : {}) },
      });
    } catch (err) {
      setPageError((err as Error).message ?? 'Something went wrong.');
    }
  }

  /**
   * A workout that never went through the rotation. It's logged straight to
   * done — there's nothing left to fill in afterwards — and flagged `custom`,
   * which keeps it out of the rotation's reckoning of what comes next while
   * still counting as a workout for the day.
   */
  async function handleLogCustomWorkout(name: string, exercises: SessionExercise[]) {
    await create({ status: 'done', payload: { kind: 'session', custom: true, day: name, exercises } });
    setCustomWorkoutOpen(false);
  }

  async function handleLogCardio(activity: CardioActivity, exercise: SessionExercise) {
    await create({ status: 'done', payload: cardioSessionPayload(activity.name, exercise) });
    setCardioTarget(null);
  }

  async function handleSaveGoals(goals: WeeklyGoals) {
    const payload = { kind: 'weeklyGoals', ...goals };
    const goalsEntry = findWeeklyGoalsEntry(entries);
    if (goalsEntry) await update(goalsEntry.id, { payload });
    else await create({ payload });
    setGoalsFormOpen(false);
  }

  function updateDraft(index: number, patch: Partial<ExerciseDraft>) {
    setDraftExercises((prev) => prev.map((draft, i) => (i === index ? { ...draft, ...patch } : draft)));
  }

  async function handleCompleteWorkout() {
    if (!activeSession) return;
    setPageError(null);
    try {
      await update(activeSession.id, {
        status: 'done',
        payload: {
          ...activeSession.payload,
          exercises: draftExercises.map((draft, index) => exerciseFromDraft(draft, activeExercises[index])),
        },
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

  const dialogOpen = templateEditorOpen || customWorkoutOpen || goalsFormOpen || cardioTarget != null;

  return (
    <View className="flex-1 bg-background p-4">
      {/* A fixed height, so the page doesn't shift as cardio takes the gym's buttons away. */}
      <View className="mb-4 h-10 flex-row items-center justify-between gap-2">
        <Text className={`shrink text-xl font-semibold ${accentClasses.text}`} numberOfLines={1}>
          Workout
        </Text>
        {type === 'gym' && (
          <View className="flex-row gap-2">
            <Button variant="secondary" onPress={() => setCustomWorkoutOpen(true)}>
              Log workout
            </Button>
            <Button variant="secondary" onPress={() => setTemplateEditorOpen(true)}>
              Edit exercises
            </Button>
          </View>
        )}
      </View>
      <ErrorBanner message={error} />
      <ErrorBanner message={pageError} />
      {loading ? (
        <Spinner />
      ) : (
        <NextFieldScrollView
          contentContainerClassName={`gap-4 ${BOTTOM_NAV_CLEARANCE}`}
          // Only for the sets on this page: a dialog's keyboard would shift it about in the background.
          automaticallyAdjustKeyboardInsets={activeSession != null && !dialogOpen}>
          <WeeklyWorkoutCard
            progress={weekProgress(entries)}
            selected={type}
            onSelect={setType}
            onEditGoals={() => setGoalsFormOpen(true)}
            accent={accentKey}
          />

          {type === 'cardio' ? (
            <View className="items-center gap-3 rounded-md border border-border bg-surface p-4">
              <Text className="text-sm text-ink-muted">What did you do?</Text>
              <View className="flex-row gap-2">
                {CARDIO_ACTIVITIES.map((activity) => (
                  <Pressable
                    key={activity.name}
                    onPress={() => setCardioTarget(activity)}
                    accessibilityRole="button"
                    accessibilityLabel={`Log ${activity.name}`}
                    className="flex-1 items-center gap-1.5 rounded-md border border-border bg-surface-raised py-3 active:opacity-80">
                    <Ionicons name={activity.icon} size={24} color={colors.ink} />
                    <Text className="text-sm text-ink">{activity.name}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : activeSession ? (
            <View className="gap-3 rounded-md border border-border bg-surface p-3">
              <Text className="text-base font-semibold text-ink">
                {sessionLabel(activeSession)} — in progress
              </Text>
              {draftExercises.length === 0 ? (
                <Text className="text-sm text-ink-muted">
                  No exercises defined for this day yet — add some via "Edit exercises".
                </Text>
              ) : (
                <NextFieldGroup>
                  {draftExercises.map((draft, index) => {
                    const source = activeExercises[index];
                    const target = source ? describeTarget(source) : null;
                    return (
                      <View key={index} className="gap-2 border-t border-border-subtle pt-3">
                        <Text className="text-sm font-semibold text-ink">
                          {draft.title}
                          {target != null && (
                            <Text className="text-xs text-ink-muted">{` (target: ${target})`}</Text>
                          )}
                        </Text>
                        <ExerciseInputs
                          draft={draft}
                          onChange={(patch) => updateDraft(index, patch)}
                          target={source}
                          position={index}
                        />
                      </View>
                    );
                  })}
                </NextFieldGroup>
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
              <Button accent={accentKey} onPress={() => handleStartWorkout(nextDay)}>
                {`Start ${nextDay} workout`}
              </Button>
              <Button variant="secondary" onPress={() => setWorkoutPickerOpen(true)}>
                Choose a different workout
              </Button>
            </View>
          ) : (
            <View className="items-center gap-3 rounded-md border border-border bg-surface p-4">
              <Text className="text-sm text-ink-muted">
                {days.length === 0
                  ? 'No workouts in your rotation yet — add one via "Edit exercises".'
                  : 'Every workout is paused — resume one via "Edit exercises".'}
              </Text>
              {days.length > 0 && (
                <Button variant="secondary" onPress={() => setWorkoutPickerOpen(true)}>
                  Choose a workout
                </Button>
              )}
            </View>
          )}

          {doneSessions.length > 0 && (
            <View className="gap-2">
              <Text className="text-sm font-semibold text-ink-muted">
                {type === 'cardio' ? 'Recent cardio' : 'Recent workouts'}
              </Text>
              {doneSessions.map((session) => {
                const cardio = type === 'cardio' ? describeCardio(session) : null;
                return (
                  <Pressable
                    key={session.id}
                    className="flex-row items-center justify-between rounded-md border border-border bg-surface p-3 active:bg-surface-raised"
                    // A cardio row already says everything there is to open.
                    disabled={type === 'cardio'}
                    onPress={() => setViewSessionTarget(session)}>
                    <View className="shrink gap-0.5">
                      <Text className="text-sm text-ink">
                        {sessionLabel(session)} — {new Date(session.updated_at).toLocaleDateString()}
                      </Text>
                      {cardio != null && <Text className="text-xs text-ink-muted">{cardio}</Text>}
                    </View>
                    <Pressable onPress={() => setDeleteSessionTarget(session)} hitSlop={8}>
                      <Text className="text-xs text-danger">Delete</Text>
                    </Pressable>
                  </Pressable>
                );
              })}
            </View>
          )}
        </NextFieldScrollView>
      )}
      {templateEditorOpen && (
        <FullScreenModal
          title="Edit exercises"
          onClose={editorConfirm ? editorConfirm.onCancel : () => setTemplateEditorOpen(false)}
          accent={accentKey}
          overlay={
            editorConfirm ? (
              <DialogCard title={editorConfirm.title} onClose={editorConfirm.onCancel}>
                <ConfirmDialogBody
                  message={editorConfirm.message}
                  confirmLabel={editorConfirm.confirmLabel}
                  error={pageError}
                  onConfirm={editorConfirm.onConfirm}
                  onCancel={editorConfirm.onCancel}
                />
              </DialogCard>
            ) : null
          }>
          <NextFieldScrollView
            className="flex-1"
            contentContainerClassName="p-4 pb-12"
            keyboardShouldPersistTaps="handled">
            <ExerciseTemplateEditor
              days={dayEntries}
              templates={templates}
              onCreateExercise={handleCreateTemplate}
              onUpdateExercise={handleUpdateTemplate}
              onDeleteExercise={(entry) => setDeleteTemplateTarget(entry)}
              onCreateDay={handleCreateDay}
              onMoveDay={handleMoveDay}
              onTogglePaused={handleTogglePaused}
              onDeleteDay={(name) => setDeleteDayTarget(name)}
              accent={accentKey}
            />
          </NextFieldScrollView>
        </FullScreenModal>
      )}
      {cardioTarget && (
        <Modal title={cardioTarget.name} onClose={() => setCardioTarget(null)}>
          <CardioLogForm
            activity={cardioTarget}
            onSubmit={(exercise) => handleLogCardio(cardioTarget, exercise)}
            onCancel={() => setCardioTarget(null)}
            accent={accentKey}
          />
        </Modal>
      )}
      {goalsFormOpen && (
        <Modal title="Weekly goals" onClose={() => setGoalsFormOpen(false)}>
          <WeeklyGoalsForm
            initial={weeklyGoals(entries)}
            onSubmit={handleSaveGoals}
            onCancel={() => setGoalsFormOpen(false)}
            accent={accentKey}
          />
        </Modal>
      )}
      {customWorkoutOpen && (
        <Modal title="Log a workout" onClose={() => setCustomWorkoutOpen(false)}>
          <CustomWorkoutForm
            onSubmit={handleLogCustomWorkout}
            onCancel={() => setCustomWorkoutOpen(false)}
            accent={accentKey}
          />
        </Modal>
      )}
      {workoutPickerOpen && (
        <Modal title="Choose a workout" onClose={() => setWorkoutPickerOpen(false)}>
          <WorkoutPicker
            days={dayEntries}
            templates={templates}
            nextDay={nextDay}
            onPick={handleStartWorkout}
            onCancel={() => setWorkoutPickerOpen(false)}
            accent={accentKey}
          />
        </Modal>
      )}
      {viewSessionTarget && (
        <ExerciseView
          title={`${sessionLabel(viewSessionTarget)} — ${new Date(
            viewSessionTarget.updated_at,
          ).toLocaleDateString()}`}
          workout={sessionExercises(viewSessionTarget)}
          onCancel={() => setViewSessionTarget(null)}
        />
      )}
      {deleteSessionTarget && (
        <ConfirmDialog
          title={deleteSessionTarget.status === 'active' ? 'Discard workout' : 'Delete workout'}
          message={`${deleteSessionTarget.status === 'active' ? 'Discard' : 'Delete'} this ${sessionLabel(
            deleteSessionTarget,
          )} workout?`}
          confirmLabel={deleteSessionTarget.status === 'active' ? 'Discard' : 'Delete'}
          onConfirm={handleDeleteSession}
          onCancel={() => setDeleteSessionTarget(null)}
        />
      )}
    </View>
  );
}
