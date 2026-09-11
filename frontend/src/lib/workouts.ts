import type { Entry } from '@/api/types';

export type ExerciseKind = 'strength' | 'cardio';
export type DistanceUnit = 'mi' | 'km' | 'm';

export const DISTANCE_UNITS: DistanceUnit[] = ['mi', 'km', 'm'];

/**
 * One exercise within a workout session: what the template asked for
 * (`target*`) next to what actually got done. A one-off workout logged outside
 * the rotation has no template behind it, so its targets are 0 — see
 * describeTarget().
 *
 * Strength and cardio share one type rather than splitting in two: `actualSets`
 * counts sets under a barbell and intervals on a track equally well, and
 * everything either kind adds is optional to the other. `exerciseKind` is
 * absent on everything logged before cardio existed, all of which was strength.
 */
export interface SessionExercise {
  title: string;
  exerciseKind?: ExerciseKind;
  targetSets: number;
  targetReps: number;
  actualSets: number | null;
  actualReps: number | null;
  weight: number | null;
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
  sets: string;
  reps: string;
  weight: string;
  distance: string;
  minutes: string;
  seconds: string;
}

export function emptyDraft(overrides: Partial<ExerciseDraft> = {}): ExerciseDraft {
  return {
    title: '',
    exerciseKind: 'strength',
    distanceUnit: 'mi',
    sets: '',
    reps: '',
    weight: '',
    distance: '',
    minutes: '',
    seconds: '',
    ...overrides,
  };
}

function numberText(value: number | null | undefined): string {
  return value == null ? '' : String(value);
}

export function draftFromExercise(exercise: SessionExercise): ExerciseDraft {
  const duration = exercise.durationSeconds;
  return emptyDraft({
    title: exercise.title,
    exerciseKind: isCardio(exercise) ? 'cardio' : 'strength',
    distanceUnit: unitOf(exercise),
    sets: numberText(exercise.actualSets),
    reps: numberText(exercise.actualReps),
    weight: numberText(exercise.weight),
    distance: numberText(exercise.distance),
    minutes: duration == null ? '' : String(Math.floor(duration / 60)),
    seconds: duration == null ? '' : String(Math.round(duration % 60)),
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
    return { ...base, actualReps: toNumber(draft.reps), weight: toNumber(draft.weight) };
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
 * What was asked for: "3x8" under a barbell, "8 x 100 m" or "3.5 mi in 28:00"
 * on the track. Null when nothing was — a one-off log, or a cardio exercise
 * added as simply "go for a run".
 */
export function describeTarget(exercise: SessionExercise): string | null {
  if (!isCardio(exercise)) {
    if (exercise.targetSets <= 0 && exercise.targetReps <= 0) return null;
    return `${exercise.targetSets}x${exercise.targetReps}`;
  }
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
  if (!cardio) return exercise;
  return {
    ...exercise,
    distanceUnit: readUnit(payload.distanceUnit),
    targetDistance: payloadNumber(payload, 'targetDistance'),
    targetDurationSeconds: payloadNumber(payload, 'targetDurationSeconds'),
    distance: null,
    durationSeconds: null,
  };
}

/** The entry payload for a template prescribing `draft` on `day`. */
export function templatePayloadFromDraft(day: string, draft: ExerciseDraft): Record<string, unknown> {
  const shared = {
    kind: 'template',
    day,
    title: draft.title.trim(),
    exerciseKind: draft.exerciseKind,
    targetSets: toNumber(draft.sets) ?? 0,
  };
  if (draft.exerciseKind !== 'cardio') {
    return { ...shared, targetReps: toNumber(draft.reps) ?? 0 };
  }
  return {
    ...shared,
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
