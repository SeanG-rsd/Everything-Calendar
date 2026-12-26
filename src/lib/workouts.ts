import type { Entry } from '@/api/types';
import { nextDayInRotation } from './workoutDays';

export type ExerciseKind = 'strength' | 'cardio';
export type DistanceUnit = 'mi' | 'km' | 'm';

export const DISTANCE_UNITS: DistanceUnit[] = ['mi', 'km', 'm'];

/** One set of a strength exercise, planned or done. Either number can go untracked. */
export interface SetLine {
  reps: number | null;
  weight: number | null;
}

/**
 * One exercise within a workout session: what the template asked for next to
 * what actually got done. A one-off workout logged outside the rotation has no
 * template behind it, so it plans nothing.
 *
 * Strength and cardio share one type rather than splitting in two: `actualSets`
 * counts sets under a barbell and intervals on a track equally well, and
 * everything either kind adds is optional to the other. `exerciseKind` is
 * absent on everything logged before cardio existed, all of which was strength.
 */
export interface SessionExercise {
  title: string;
  exerciseKind?: ExerciseKind;
  /**
   * Cardio's planned intervals. On strength, only what was planned before
   * each set got its own line: that many sets at `targetReps`. See plannedSetsOf().
   */
  targetSets: number;
  targetReps: number;
  /** Strength only: the template's plan, one line per set. */
  plannedSets?: SetLine[];
  actualSets: number | null;
  /** Strength logged before each set got its own line: every set at these. See loggedSetsOf(). */
  actualReps: number | null;
  weight: number | null;
  /**
   * Strength only: every set done, one line each, so the reps and weight can
   * change from one set to the next. `actualSets` holds how many there were.
   */
  loggedSets?: SetLine[];
  /** Cardio only. */
  distanceUnit?: DistanceUnit;
  targetDistance?: number | null;
  targetDurationSeconds?: number | null;
  distance?: number | null;
  durationSeconds?: number | null;
}

export function isCardio(exercise: SessionExercise): boolean {
  return exercise.exerciseKind === 'cardio';
}

function positive(value: number | null | undefined): number | null {
  return value != null && Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * `count` copies of one set: how a "3x8" from before each set got its own line
 * reads now. Nothing tracked at all reads as no sets rather than one blank one.
 */
function repeatSet(count: number | null, reps: number | null, weight: number | null): SetLine[] {
  if (count == null && reps == null && weight == null) return [];
  const length = count != null && count >= 1 ? Math.round(count) : 1;
  return Array.from({ length }, () => ({ reps, weight }));
}

/** What a strength exercise got done, one line per set. */
export function loggedSetsOf(exercise: SessionExercise): SetLine[] {
  if (Array.isArray(exercise.loggedSets)) return exercise.loggedSets;
  return repeatSet(exercise.actualSets, exercise.actualReps, exercise.weight);
}

/** What a strength exercise's template planned, one line per set. */
export function plannedSetsOf(exercise: SessionExercise): SetLine[] {
  if (Array.isArray(exercise.plannedSets)) return exercise.plannedSets;
  return repeatSet(positive(exercise.targetSets), positive(exercise.targetReps), null);
}

/** "135 × 8", or whichever half there is. Null when neither was given. */
export function describeSet(line: SetLine): string | null {
  const reps = positive(line.reps);
  const weight = positive(line.weight);
  if (weight != null && reps != null) return `${weight} × ${reps}`;
  if (weight != null) return `${weight} lbs`;
  if (reps != null) return `${reps} reps`;
  return null;
}

function readUnit(value: unknown): DistanceUnit {
  return DISTANCE_UNITS.includes(value as DistanceUnit) ? (value as DistanceUnit) : 'mi';
}

export function unitOf(exercise: SessionExercise): DistanceUnit {
  return readUnit(exercise.distanceUnit);
}

/** Cycles the unit control — with only three of them, a picker would cost more taps. */
export function nextDistanceUnit(unit: DistanceUnit): DistanceUnit {
  return DISTANCE_UNITS[(DISTANCE_UNITS.indexOf(unit) + 1) % DISTANCE_UNITS.length];
}

/** A blank field means "didn't track it", which stays null rather than becoming 0. */
export function toNumber(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

export function toDurationSeconds(minutes: string, seconds: string): number | null {
  const mins = toNumber(minutes);
  const secs = toNumber(seconds);
  if (mins == null && secs == null) return null;
  return (mins ?? 0) * 60 + (secs ?? 0);
}

/** m:ss — a sprint reads 0:12 and a run reads 28:30, both naturally. */
export function formatDuration(totalSeconds: number | null | undefined): string | null {
  if (totalSeconds == null || !Number.isFinite(totalSeconds) || totalSeconds <= 0) return null;
  const rounded = Math.round(totalSeconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

export function formatDistance(distance: number | null | undefined, unit: DistanceUnit): string | null {
  if (distance == null || !Number.isFinite(distance) || distance <= 0) return null;
  return `${distance} ${unit}`;
}

/**
 * The editable shape of an exercise. Its fields stay strings while they're
 * being typed: parsing on every keystroke turns "3." into 3 and swallows the
 * decimal point, which makes 3.5 miles — or a 2.5 lb plate — impossible to
 * enter.
 */
export interface ExerciseDraft {
  title: string;
  exerciseKind: ExerciseKind;
  distanceUnit: DistanceUnit;
  /** Cardio's interval count. */
  sets: string;
  /** Strength: one line per set, never empty. */
  setLines: SetLineDraft[];
  distance: string;
  minutes: string;
  seconds: string;
}

export interface SetLineDraft {
  reps: string;
  weight: string;
}

export function emptyDraft(overrides: Partial<ExerciseDraft> = {}): ExerciseDraft {
  return {
    title: '',
    exerciseKind: 'strength',
    distanceUnit: 'mi',
    sets: '',
    setLines: [{ reps: '', weight: '' }],
    distance: '',
    minutes: '',
    seconds: '',
    ...overrides,
  };
}

/**
 * The line "Add set" appends: a copy of the last one, since the usual change
 * from one set to the next is one number rather than both.
 */
export function nextSetLine(lines: SetLineDraft[]): SetLineDraft {
  const last = lines[lines.length - 1];
  return last ? { ...last } : { reps: '', weight: '' };
}

function numberText(value: number | null | undefined): string {
  return value == null ? '' : String(value);
}

export function setLineDraft(line: SetLine): SetLineDraft {
  return { reps: numberText(line.reps), weight: numberText(line.weight) };
}

function setLineFromDraft(line: SetLineDraft): SetLine {
  return { reps: toNumber(line.reps), weight: toNumber(line.weight) };
}

function durationFields(totalSeconds: number | null | undefined): Pick<ExerciseDraft, 'minutes' | 'seconds'> {
  if (totalSeconds == null) return { minutes: '', seconds: '' };
  return { minutes: String(Math.floor(totalSeconds / 60)), seconds: String(Math.round(totalSeconds % 60)) };
}

/**
 * An exercise as the in-progress card edits it. One just started from its
 * template has nothing logged yet, so it opens with a blank line per planned
 * set — the plan's own numbers show beside those lines rather than in them,
 * so an exercise that gets skipped isn't logged as done.
 */
export function draftFromExercise(exercise: SessionExercise): ExerciseDraft {
  const cardio = isCardio(exercise);
  const logged = cardio ? [] : loggedSetsOf(exercise);
  const setLines =
    logged.length > 0
      ? logged.map(setLineDraft)
      : (cardio ? [] : plannedSetsOf(exercise)).map(() => ({ reps: '', weight: '' }));
  return emptyDraft({
    title: exercise.title,
    exerciseKind: cardio ? 'cardio' : 'strength',
    distanceUnit: unitOf(exercise),
    sets: numberText(exercise.actualSets),
    ...(setLines.length > 0 ? { setLines } : {}),
    distance: numberText(exercise.distance),
    ...durationFields(exercise.durationSeconds),
  });
}

/** `targets` carries over what a template asked for; a one-off log has none. */
export function exerciseFromDraft(draft: ExerciseDraft, targets?: SessionExercise): SessionExercise {
  const base: SessionExercise = {
    title: draft.title.trim(),
    exerciseKind: draft.exerciseKind,
    targetSets: targets?.targetSets ?? 0,
    targetReps: targets?.targetReps ?? 0,
    actualSets: toNumber(draft.sets),
    actualReps: null,
    weight: null,
  };
  if (draft.exerciseKind !== 'cardio') {
    // A line left entirely blank was skipped, or added by mistake, rather than done.
    const loggedSets = draft.setLines
      .map(setLineFromDraft)
      .filter((line) => line.reps != null || line.weight != null);
    return {
      ...base,
      ...(targets ? { plannedSets: plannedSetsOf(targets) } : {}),
      actualSets: loggedSets.length > 0 ? loggedSets.length : null,
      loggedSets,
    };
  }
  return {
    ...base,
    distanceUnit: draft.distanceUnit,
    targetDistance: targets?.targetDistance ?? null,
    targetDurationSeconds: targets?.targetDurationSeconds ?? null,
    distance: toNumber(draft.distance),
    durationSeconds: toDurationSeconds(draft.minutes, draft.seconds),
  };
}

/**
 * What a cardio exercise was asked for: "8 x 100 m" or "3.5 mi in 28:00". Null
 * when nothing was — a one-off log, or one added as simply "go for a run" —
 * and always for strength, whose plan is shown set by set instead. See
 * plannedSetsOf().
 */
export function describeTarget(exercise: SessionExercise): string | null {
  if (!isCardio(exercise)) return null;
  const distance = formatDistance(exercise.targetDistance, unitOf(exercise));
  const duration = formatDuration(exercise.targetDurationSeconds);
  const sets = exercise.targetSets > 0 ? exercise.targetSets : null;
  const core = distance ? (sets ? `${sets} x ${distance}` : distance) : sets ? `${sets} x` : null;
  if (core && duration) return `${core} in ${duration}`;
  return core ?? duration;
}

export function templateTitle(entry: Entry): string {
  return typeof entry.payload.title === 'string' ? entry.payload.title : `Exercise #${entry.id}`;
}

function payloadNumber(payload: Record<string, unknown>, key: string): number | null {
  const value = payload[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function readSetLines(value: unknown): SetLine[] | null {
  if (!Array.isArray(value)) return null;
  return value.map((line) => {
    const record = typeof line === 'object' && line !== null ? (line as Record<string, unknown>) : {};
    return { reps: payloadNumber(record, 'reps'), weight: payloadNumber(record, 'weight') };
  });
}

/** A rotation template read as the exercise it prescribes: targets filled in, actuals blank. */
export function exerciseFromTemplate(entry: Entry): SessionExercise {
  const payload = entry.payload;
  const cardio = payload.exerciseKind === 'cardio';
  const exercise: SessionExercise = {
    title: templateTitle(entry),
    exerciseKind: cardio ? 'cardio' : 'strength',
    targetSets: payloadNumber(payload, 'targetSets') ?? 0,
    targetReps: payloadNumber(payload, 'targetReps') ?? 0,
    actualSets: null,
    actualReps: null,
    weight: null,
  };
  if (!cardio) {
    // A template from before each set got its own line planned a count of
    // identical sets instead, some with one expected weight for all of them.
    const plannedSets =
      readSetLines(payload.plannedSets) ??
      repeatSet(
        positive(exercise.targetSets),
        positive(exercise.targetReps),
        payloadNumber(payload, 'targetWeight'),
      );
    return { ...exercise, targetSets: 0, targetReps: 0, plannedSets };
  }
  return {
    ...exercise,
    distanceUnit: readUnit(payload.distanceUnit),
    targetDistance: payloadNumber(payload, 'targetDistance'),
    targetDurationSeconds: payloadNumber(payload, 'targetDurationSeconds'),
    distance: null,
    durationSeconds: null,
  };
}

/** A template as the routine editor edits it — the inverse of templatePayloadFromDraft(). */
export function draftFromTemplate(entry: Entry): ExerciseDraft {
  const exercise = exerciseFromTemplate(entry);
  const planned = isCardio(exercise) ? [] : plannedSetsOf(exercise);
  return emptyDraft({
    title: exercise.title,
    exerciseKind: isCardio(exercise) ? 'cardio' : 'strength',
    distanceUnit: unitOf(exercise),
    sets: exercise.targetSets > 0 ? String(exercise.targetSets) : '',
    ...(planned.length > 0 ? { setLines: planned.map(setLineDraft) } : {}),
    distance: numberText(exercise.targetDistance),
    ...durationFields(exercise.targetDurationSeconds),
  });
}

/** The entry payload for a template prescribing `draft` on `day`. */
export function templatePayloadFromDraft(day: string, draft: ExerciseDraft): Record<string, unknown> {
  const shared = {
    kind: 'template',
    day,
    title: draft.title.trim(),
    exerciseKind: draft.exerciseKind,
  };
  if (draft.exerciseKind !== 'cardio') {
    // Blank lines stay: a set planned without numbers is still a set to do.
    return { ...shared, plannedSets: draft.setLines.map(setLineFromDraft) };
  }
  return {
    ...shared,
    targetSets: toNumber(draft.sets) ?? 0,
    targetReps: 0,
    distanceUnit: draft.distanceUnit,
    targetDistance: toNumber(draft.distance),
    targetDurationSeconds: toDurationSeconds(draft.minutes, draft.seconds),
  };
}

export function isSessionEntry(entry: Entry): boolean {
  return entry.payload.kind === 'session';
}

export function sessionExercises(entry: Entry): SessionExercise[] {
  return Array.isArray(entry.payload.exercises) ? (entry.payload.exercises as SessionExercise[]) : [];
}

/**
 * A workout logged ad hoc rather than started from the rotation. It keeps its
 * own name in `payload.day` — the same slot a rotation session uses — so every
 * session still has exactly one label to render, and carries a flag so the
 * rotation can tell the two apart. See rotationSessions().
 */
export function isCustomSession(entry: Entry): boolean {
  return entry.payload.custom === true;
}

export function sessionName(entry: Entry): string {
  const name = typeof entry.payload.day === 'string' ? entry.payload.day.trim() : '';
  return name === '' ? 'Workout' : name;
}

/** Rotation sessions read "Push Day"; a one-off goes by whatever it was called. */
export function sessionLabel(entry: Entry): string {
  const name = sessionName(entry);
  return isCustomSession(entry) ? name : `${name} Day`;
}

/**
 * A rotation day picked by hand in place of the suggested one. Unlike a custom
 * session it's a real rotation day, template targets and all, so it keeps its
 * "Day" label — it just doesn't move the cycle along.
 */
export function isOffCycleSession(entry: Entry): boolean {
  return entry.payload.offCycle === true;
}

/**
 * Only the sessions that step through the rotation. One-offs and off-cycle
 * picks are detours rather than steps, so doing one has to leave the cycle
 * exactly where it was — and a one-off's name isn't a rotation day at all,
 * which would otherwise read as "not in the rotation" and send the next
 * workout back to the start.
 */
export function rotationSessions(entries: Entry[]): Entry[] {
  return entries.filter(
    (entry) => isSessionEntry(entry) && !isCustomSession(entry) && !isOffCycleSession(entry),
  );
}

/** The rotation day due after the last one finished. */
export function computeNextDay(entries: Entry[], days: string[], activeDays: string[]): string | null {
  const doneSessions = rotationSessions(entries).filter((e) => e.status === 'done');
  const latest =
    doneSessions.length === 0
      ? null
      : doneSessions.reduce((a, b) => (new Date(a.updated_at) > new Date(b.updated_at) ? a : b));
  const lastDay = typeof latest?.payload.day === 'string' ? latest.payload.day : null;
  return nextDayInRotation(days, activeDays, lastDay);
}
