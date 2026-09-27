import type { Entry } from '@/api/types';
import {
  describeSet,
  describeTarget,
  draftFromExercise,
  draftFromTemplate,
  emptyDraft,
  exerciseFromDraft,
  exerciseFromTemplate,
  formatDistance,
  formatDuration,
  isCardio,
  isCustomSession,
  isOffCycleSession,
  isSessionEntry,
  loggedSetsOf,
  nextDistanceUnit,
  nextSetLine,
  plannedSetsOf,
  rotationSessions,
  sessionExercises,
  sessionLabel,
  sessionName,
  templatePayloadFromDraft,
  toDurationSeconds,
  type SessionExercise,
} from '../workouts';

function makeEntry(id: number, payload: Record<string, unknown>, status = 'done'): Entry {
  return {
    id,
    module_id: 1,
    status,
    payload,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };
}

const exercise = (over: Partial<SessionExercise> = {}): SessionExercise => ({
  title: 'Bench Press',
  targetSets: 3,
  targetReps: 8,
  actualSets: 3,
  actualReps: 8,
  weight: 135,
  ...over,
});

describe('isSessionEntry', () => {
  it('matches only session entries', () => {
    expect(isSessionEntry(makeEntry(1, { kind: 'session', day: 'Push' }))).toBe(true);
    expect(isSessionEntry(makeEntry(2, { kind: 'template', day: 'Push' }))).toBe(false);
    expect(isSessionEntry(makeEntry(3, { kind: 'day', name: 'Push' }))).toBe(false);
  });
});

describe('sessionExercises', () => {
  it('reads the exercise list', () => {
    const entry = makeEntry(1, { kind: 'session', exercises: [exercise()] });
    expect(sessionExercises(entry)).toEqual([exercise()]);
  });

  it('falls back to empty for a session written without one', () => {
    expect(sessionExercises(makeEntry(1, { kind: 'session' }))).toEqual([]);
    expect(sessionExercises(makeEntry(2, { kind: 'session', exercises: 'nope' }))).toEqual([]);
  });
});

describe('isCustomSession', () => {
  it('flags one-off workouts and nothing else', () => {
    expect(isCustomSession(makeEntry(1, { kind: 'session', custom: true, day: 'Legs' }))).toBe(true);
    expect(isCustomSession(makeEntry(2, { kind: 'session', day: 'Push' }))).toBe(false);
  });
});

describe('sessionName / sessionLabel', () => {
  it('appends "Day" only for rotation sessions', () => {
    expect(sessionLabel(makeEntry(1, { kind: 'session', day: 'Push' }))).toBe('Push Day');
    expect(sessionLabel(makeEntry(2, { kind: 'session', custom: true, day: 'Hotel gym' }))).toBe('Hotel gym');
  });

  it('names an unnamed one-off rather than rendering blank', () => {
    expect(sessionName(makeEntry(1, { kind: 'session', custom: true, day: '  ' }))).toBe('Workout');
    expect(sessionLabel(makeEntry(2, { kind: 'session', custom: true }))).toBe('Workout');
  });
});

describe('isOffCycleSession', () => {
  it('flags hand-picked rotation days and nothing else', () => {
    expect(isOffCycleSession(makeEntry(1, { kind: 'session', offCycle: true, day: 'Legs' }))).toBe(true);
    expect(isOffCycleSession(makeEntry(2, { kind: 'session', day: 'Push' }))).toBe(false);
  });

  it('still labels a hand-picked day as a rotation day', () => {
    expect(sessionLabel(makeEntry(1, { kind: 'session', offCycle: true, day: 'Legs' }))).toBe('Legs Day');
  });
});

describe('rotationSessions', () => {
  it('drops one-offs and off-cycle picks so they cannot move the rotation along', () => {
    const entries = [
      makeEntry(1, { kind: 'day', name: 'Push' }),
      makeEntry(2, { kind: 'session', day: 'Push' }),
      makeEntry(3, { kind: 'session', custom: true, day: 'Hotel gym' }),
      makeEntry(4, { kind: 'template', day: 'Push', title: 'Bench Press' }),
      makeEntry(5, { kind: 'session', offCycle: true, day: 'Legs' }),
    ];
    expect(rotationSessions(entries).map((e) => e.id)).toEqual([2]);
  });
});

describe('isCardio', () => {
  it('reads everything logged before cardio existed as strength', () => {
    expect(isCardio(exercise())).toBe(false);
    expect(isCardio(exercise({ exerciseKind: 'strength' }))).toBe(false);
    expect(isCardio(exercise({ exerciseKind: 'cardio' }))).toBe(true);
  });
});

describe('nextDistanceUnit', () => {
  it('cycles through the three units', () => {
    expect(nextDistanceUnit('mi')).toBe('km');
    expect(nextDistanceUnit('km')).toBe('m');
    expect(nextDistanceUnit('m')).toBe('mi');
  });
});

describe('formatDuration', () => {
  it('pads the seconds so a sprint and a run read alike', () => {
    expect(formatDuration(12)).toBe('0:12');
    expect(formatDuration(90)).toBe('1:30');
    expect(formatDuration(1710)).toBe('28:30');
  });

  it('has nothing to show for an untracked time', () => {
    expect(formatDuration(null)).toBeNull();
    expect(formatDuration(0)).toBeNull();
    expect(formatDuration(undefined)).toBeNull();
  });
});

describe('toDurationSeconds', () => {
  it('combines the two fields, treating a blank one as zero', () => {
    expect(toDurationSeconds('28', '30')).toBe(1710);
    expect(toDurationSeconds('', '12')).toBe(12);
    expect(toDurationSeconds('5', '')).toBe(300);
  });

  it('is null only when neither field was filled in', () => {
    expect(toDurationSeconds('', '')).toBeNull();
  });
});

describe('formatDistance', () => {
  it('renders the value with its unit', () => {
    expect(formatDistance(3.5, 'mi')).toBe('3.5 mi');
    expect(formatDistance(100, 'm')).toBe('100 m');
  });

  it('has nothing to show for an untracked distance', () => {
    expect(formatDistance(null, 'mi')).toBeNull();
    expect(formatDistance(0, 'mi')).toBeNull();
  });
});

describe('describeTarget', () => {
  it('leaves strength to its set-by-set plan', () => {
    expect(describeTarget(exercise())).toBeNull();
  });

  it('is null when nothing was targeted', () => {
    expect(describeTarget(exercise({ exerciseKind: 'cardio', targetSets: 0, targetReps: 0 }))).toBeNull();
  });

  it('reads sprint intervals as sets by distance', () => {
    const sprints = exercise({
      exerciseKind: 'cardio',
      targetSets: 8,
      targetReps: 0,
      distanceUnit: 'm',
      targetDistance: 100,
    });
    expect(describeTarget(sprints)).toBe('8 x 100 m');
  });

  it('reads a run as a distance, with its time when there is one', () => {
    const run = exercise({
      exerciseKind: 'cardio',
      targetSets: 0,
      targetReps: 0,
      targetDistance: 3.5,
      targetDurationSeconds: 1680,
    });
    expect(describeTarget(run)).toBe('3.5 mi in 28:00');
    expect(describeTarget({ ...run, targetDurationSeconds: null })).toBe('3.5 mi');
    expect(describeTarget({ ...run, targetDistance: null })).toBe('28:00');
  });
});

describe('describeSet', () => {
  it('reads weight by reps, or whichever half there is', () => {
    expect(describeSet({ reps: 8, weight: 135 })).toBe('135 × 8');
    expect(describeSet({ reps: 8, weight: null })).toBe('8 reps');
    expect(describeSet({ reps: null, weight: 135 })).toBe('135 lbs');
    expect(describeSet({ reps: null, weight: null })).toBeNull();
  });
});

describe('plannedSetsOf / loggedSetsOf', () => {
  it('reads a set list as written', () => {
    const plan = [
      { reps: 8, weight: 135 },
      { reps: 6, weight: 185 },
    ];
    expect(plannedSetsOf(exercise({ plannedSets: plan }))).toEqual(plan);
    expect(loggedSetsOf(exercise({ loggedSets: plan }))).toEqual(plan);
  });

  it('expands a count from before each set got its own line', () => {
    expect(plannedSetsOf(exercise())).toEqual([
      { reps: 8, weight: null },
      { reps: 8, weight: null },
      { reps: 8, weight: null },
    ]);
    expect(loggedSetsOf(exercise())).toEqual([
      { reps: 8, weight: 135 },
      { reps: 8, weight: 135 },
      { reps: 8, weight: 135 },
    ]);
  });

  it('reads nothing planned or tracked as no sets', () => {
    expect(plannedSetsOf(exercise({ targetSets: 0, targetReps: 0 }))).toEqual([]);
    expect(loggedSetsOf(exercise({ actualSets: null, actualReps: null, weight: null }))).toEqual([]);
  });
});

describe('nextSetLine', () => {
  it('copies the last line', () => {
    const lines = [
      { reps: '8', weight: '135' },
      { reps: '6', weight: '185' },
    ];
    expect(nextSetLine(lines)).toEqual({ reps: '6', weight: '185' });
    expect(nextSetLine([])).toEqual({ reps: '', weight: '' });
  });
});

describe('exerciseFromDraft', () => {
  it('keeps a half-typed decimal intact by parsing only on save', () => {
    const draft = emptyDraft({ title: ' Treadmill ', exerciseKind: 'cardio', distance: '3.5', minutes: '28' });
    const logged = exerciseFromDraft(draft);
    expect(logged.title).toBe('Treadmill');
    expect(logged.distance).toBe(3.5);
    expect(logged.durationSeconds).toBe(1680);
  });

  it('leaves the other kind of fields off entirely', () => {
    const cardio = exerciseFromDraft(emptyDraft({ title: 'Run', exerciseKind: 'cardio', sets: '4' }));
    expect(cardio).toMatchObject({ actualSets: 4, actualReps: null, weight: null });
    expect(cardio).not.toHaveProperty('loggedSets');
    const strength = exerciseFromDraft(emptyDraft({ title: 'Squat', setLines: [{ reps: '5', weight: '225' }] }));
    expect(strength.distance).toBeUndefined();
    expect(strength.durationSeconds).toBeUndefined();
  });

  it('logs a line per set, counting them into actualSets', () => {
    const draft = emptyDraft({
      title: 'Bench Press',
      setLines: [
        { reps: '8', weight: '135' },
        { reps: '6', weight: '185' },
      ],
    });
    expect(exerciseFromDraft(draft)).toMatchObject({
      actualSets: 2,
      loggedSets: [
        { reps: 8, weight: 135 },
        { reps: 6, weight: 185 },
      ],
    });
  });

  it('drops set lines left entirely blank, treating none at all as untracked', () => {
    const draft = emptyDraft({
      title: 'Squat',
      setLines: [
        { reps: '5', weight: '' },
        { reps: '', weight: '' },
      ],
    });
    expect(exerciseFromDraft(draft)).toMatchObject({ actualSets: 1, loggedSets: [{ reps: 5, weight: null }] });
    expect(exerciseFromDraft(emptyDraft({ title: 'Squat' }))).toMatchObject({
      actualSets: null,
      actualReps: null,
      weight: null,
      loggedSets: [],
    });
  });

  it('carries the template plan through', () => {
    const plan = [{ reps: 8, weight: 135 }];
    const targets = exercise({ plannedSets: plan, actualSets: null, actualReps: null, weight: null });
    expect(exerciseFromDraft(draftFromExercise(targets), targets).plannedSets).toEqual(plan);
    expect(exerciseFromDraft(emptyDraft({ title: 'Squat' }))).not.toHaveProperty('plannedSets');
  });
});

describe('draftFromExercise', () => {
  it('splits a logged time back into minutes and seconds', () => {
    const draft = draftFromExercise(
      exercise({ exerciseKind: 'cardio', durationSeconds: 1710, distance: 3.5, distanceUnit: 'km' }),
    );
    expect(draft).toMatchObject({ minutes: '28', seconds: '30', distance: '3.5', distanceUnit: 'km' });
  });

  it('opens a just-started exercise with a blank line per planned set', () => {
    const started = exercise({
      plannedSets: [
        { reps: 8, weight: 135 },
        { reps: 8, weight: 155 },
        { reps: 6, weight: 175 },
      ],
      actualSets: null,
      actualReps: null,
      weight: null,
    });
    expect(draftFromExercise(started).setLines).toEqual([
      { reps: '', weight: '' },
      { reps: '', weight: '' },
      { reps: '', weight: '' },
    ]);
  });

  it('opens with one blank line when nothing was planned', () => {
    const blank = exercise({ targetSets: 0, targetReps: 0, actualSets: null, actualReps: null, weight: null });
    expect(draftFromExercise(blank).setLines).toEqual([{ reps: '', weight: '' }]);
  });

  it('round-trips logged sets', () => {
    const logged = exercise({
      loggedSets: [
        { reps: 8, weight: 135 },
        { reps: 6, weight: null },
      ],
    });
    const draft = draftFromExercise(logged);
    expect(draft.setLines).toEqual([
      { reps: '8', weight: '135' },
      { reps: '6', weight: '' },
    ]);
    expect(exerciseFromDraft(draft).loggedSets).toEqual(logged.loggedSets);
  });
});

describe('exerciseFromTemplate', () => {
  it('reads a strength template set by set, into blank actuals', () => {
    const entry = makeEntry(1, {
      kind: 'template',
      day: 'Push',
      title: 'Bench Press',
      exerciseKind: 'strength',
      plannedSets: [
        { reps: 8, weight: 135 },
        { reps: 6, weight: null },
      ],
    });
    expect(exerciseFromTemplate(entry)).toEqual({
      title: 'Bench Press',
      exerciseKind: 'strength',
      targetSets: 0,
      targetReps: 0,
      plannedSets: [
        { reps: 8, weight: 135 },
        { reps: 6, weight: null },
      ],
      actualSets: null,
      actualReps: null,
      weight: null,
    });
  });

  it('expands a template from before each set got its own line', () => {
    const old = makeEntry(1, { kind: 'template', day: 'Push', title: 'Bench Press', targetSets: 3, targetReps: 8 });
    expect(exerciseFromTemplate(old).plannedSets).toEqual([
      { reps: 8, weight: null },
      { reps: 8, weight: null },
      { reps: 8, weight: null },
    ]);
    const withWeight = makeEntry(2, { kind: 'template', title: 'Bench Press', targetReps: 8, targetWeight: 135 });
    expect(exerciseFromTemplate(withWeight).plannedSets).toEqual([{ reps: 8, weight: 135 }]);
  });

  it('reads a cardio template with its distance and unit', () => {
    const entry = makeEntry(1, {
      kind: 'template',
      day: 'Track',
      title: 'Sprints',
      exerciseKind: 'cardio',
      targetSets: 8,
      targetDistance: 100,
      distanceUnit: 'm',
    });
    expect(exerciseFromTemplate(entry)).toMatchObject({
      exerciseKind: 'cardio',
      targetSets: 8,
      targetDistance: 100,
      distanceUnit: 'm',
      distance: null,
    });
  });

  it('falls back to miles for a template written without a unit', () => {
    const entry = makeEntry(1, { kind: 'template', title: 'Run', exerciseKind: 'cardio', targetDistance: 3 });
    expect(exerciseFromTemplate(entry).distanceUnit).toBe('mi');
  });
});

describe('templatePayloadFromDraft / draftFromTemplate', () => {
  it('writes a strength template set by set, blank lines included', () => {
    const draft = emptyDraft({
      title: 'Bench Press',
      setLines: [
        { reps: '8', weight: '135' },
        { reps: '', weight: '' },
      ],
    });
    expect(templatePayloadFromDraft('Push', draft)).toEqual({
      kind: 'template',
      day: 'Push',
      title: 'Bench Press',
      exerciseKind: 'strength',
      plannedSets: [
        { reps: 8, weight: 135 },
        { reps: null, weight: null },
      ],
    });
  });

  it('round-trips a strength template through the editor', () => {
    const draft = emptyDraft({
      title: 'Bench Press',
      setLines: [
        { reps: '8', weight: '135' },
        { reps: '6', weight: '185' },
      ],
    });
    expect(draftFromTemplate(makeEntry(1, templatePayloadFromDraft('Push', draft)))).toEqual(draft);
  });

  it('opens a template from before each set got its own line as that many lines', () => {
    const old = makeEntry(1, { kind: 'template', day: 'Push', title: 'Bench Press', targetSets: 2, targetReps: 8 });
    expect(draftFromTemplate(old).setLines).toEqual([
      { reps: '8', weight: '' },
      { reps: '8', weight: '' },
    ]);
  });

  it('writes a cardio template round-trippable by exerciseFromTemplate', () => {
    const draft = emptyDraft({
      title: 'Sprints',
      exerciseKind: 'cardio',
      distanceUnit: 'm',
      sets: '8',
      distance: '100',
      seconds: '15',
    });
    const entry = makeEntry(1, templatePayloadFromDraft('Track', draft));
    expect(describeTarget(exerciseFromTemplate(entry))).toBe('8 x 100 m in 0:15');
    expect(draftFromTemplate(entry)).toMatchObject({ sets: '8', distance: '100', minutes: '0', seconds: '15' });
  });
});
