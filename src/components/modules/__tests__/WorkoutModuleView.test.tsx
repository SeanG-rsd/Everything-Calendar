import { createMemoryStore } from '@/db/testUtils';
import type { DataStore } from '@/db/types';
import { useEntries } from '@/hooks/useEntries';
import { ModulesProvider, useModulesContext } from '@/modules/ModulesContext';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Keyboard, TextInput } from 'react-native';
import { WorkoutModuleView } from '../WorkoutModuleView';

let mockStore: DataStore;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/db/client', () => ({ getStore: async () => mockStore }));

jest.setTimeout(30_000);

let moduleId: number;
const all = () => mockStore.listEntries({ module_id: moduleId, limit: 100 });
const add = (payload: Record<string, unknown>, status = 'active') =>
  mockStore.insertEntry({ module_id: moduleId, status, payload });

function Harness() {
  const { findByName } = useModulesContext();
  return <WorkoutModuleView entries={useEntries({ moduleId: findByName('Daily Workout')?.id, limit: 100 })} />;
}

beforeEach(async () => {
  mockStore = createMemoryStore();
  moduleId = (await mockStore.insertModule({ name: 'Daily Workout', category: 'totals' })).id;
  await add({ kind: 'day', name: 'Push' });
  await add({ kind: 'session', day: 'Push', exercises: [] }, 'done');
});

async function open() {
  await render(
    <ModulesProvider>
      <Harness />
    </ModulesProvider>,
  );
  await screen.findByText('1/6');
}

it('logs a run towards the cardio goal and leaves the gym alone', async () => {
  await open();
  expect(screen.getByText('0/3')).toBeTruthy();
  await fireEvent.press(screen.getByText('Cardio'));
  expect(screen.queryByText('Edit exercises')).toBeNull();
  expect(screen.queryByText('Start Push workout')).toBeNull();

  await fireEvent.press(screen.getByLabelText('Log Running'));
  expect(screen.queryByLabelText('Sets')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Distance'), '3.1');
  await fireEvent.changeText(screen.getByLabelText('Min'), '28');
  await fireEvent.press(screen.getByText('Log cardio'));

  expect(await screen.findByText('1/3')).toBeTruthy();
  expect(screen.getByText('1/6')).toBeTruthy();
  expect(screen.getByText('3.1 mi · 28:00')).toBeTruthy();
  expect((await all()).at(-1)).toMatchObject({
    status: 'done',
    payload: { kind: 'session', workoutType: 'cardio', day: 'Running' },
  });

  await fireEvent.press(screen.getByText('Gym'));
  expect(screen.getByText('Start Push workout')).toBeTruthy();
  expect(screen.queryByText('3.1 mi · 28:00')).toBeNull();
});

it('saves changed goals once, then updates them', async () => {
  await open();
  for (const [gym, shown] of [['5', '1/5'], ['4', '1/4']]) {
    await fireEvent.press(screen.getByText('Edit goals'));
    await fireEvent.changeText(screen.getByLabelText('Gym workouts a week'), gym);
    await fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByText(shown)).toBeTruthy();
  }
  await waitFor(async () =>
    expect((await all()).filter((e) => e.payload.kind === 'weeklyGoals').map((e) => e.payload)).toEqual([
      { kind: 'weeklyGoals', gym: 4, cardio: 3 },
    ]),
  );
});

describe("the keyboard's Next button", () => {
  const focus = TextInput.prototype.focus as unknown as jest.Mock;
  let dismiss: jest.SpyInstance;
  beforeEach(() => {
    dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  });
  afterEach(() => dismiss.mockRestore());

  /** Presses Next in the nth field with this label, and returns the props of the one it moved to. */
  async function next(label: string, nth = 0) {
    focus.mockClear();
    await fireEvent(screen.getAllByLabelText(label)[nth], 'submitEditing');
    return focus.mock.contexts[0]?.props;
  }

  it('goes through a workout set by set, on to the next exercise, then stops', async () => {
    const plannedSets = [{ reps: 8, weight: null }, { reps: 8, weight: null }];
    await add({
      kind: 'session', day: 'Push',
      exercises: [{ title: 'Bench', plannedSets }, { title: 'Dips', plannedSets: plannedSets.slice(1) }],
    });
    await open();
    // Marks the second exercise's field out from the first's, which has the same label.
    await fireEvent.changeText(screen.getAllByLabelText('Set 1 weight')[1], '45');

    expect((await next('Set 1 weight')).accessibilityLabel).toBe('Set 1 reps');
    expect((await next('Set 1 reps')).accessibilityLabel).toBe('Set 2 weight');
    expect((await next('Set 2 weight')).accessibilityLabel).toBe('Set 2 reps');
    expect(await next('Set 2 reps')).toMatchObject({ accessibilityLabel: 'Set 1 weight', value: '45' });
    expect((await next('Set 1 weight', 1)).accessibilityLabel).toBe('Set 1 reps');
    expect(dismiss).not.toHaveBeenCalled();
    expect(await next('Set 1 reps', 1)).toBeUndefined();
    expect(dismiss).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getAllByText('Add set')[0]);
    expect((await next('Set 2 reps')).accessibilityLabel).toBe('Set 3 weight');
  });

  it('goes through a cardio log', async () => {
    await open();
    await fireEvent.press(screen.getByText('Cardio'));
    await fireEvent.press(screen.getByLabelText('Log Biking'));
    expect((await next('Distance')).accessibilityLabel).toBe('Min');
    expect((await next('Min')).accessibilityLabel).toBe('Sec');
    expect(await next('Sec')).toBeUndefined();
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it("goes from an exercise's name to its sets in a one-off workout", async () => {
    await open();
    await fireEvent.press(screen.getByText('Log workout'));
    await fireEvent.press(await screen.findByText('Add exercise'));
    await fireEvent(screen.getByPlaceholderText('Exercise 1'), 'submitEditing');
    expect(focus.mock.contexts.at(-1).props.accessibilityLabel).toBe('Set 1 weight');
    expect((await next('Set 1 reps')).placeholder).toBe('Exercise 2');
  });

  it("stops at the end of a routine rather than editing the next workout's", async () => {
    await add({ kind: 'day', name: 'Pull' });
    await add({ kind: 'template', day: 'Push', title: 'Bench' });
    await add({ kind: 'template', day: 'Pull', title: 'Row' });
    await open();
    await fireEvent.press(screen.getByText('Edit exercises'));
    await screen.findByText('Row');
    expect((await next('Set 1 weight')).accessibilityLabel).toBe('Set 1 reps');
    expect(await next('Set 1 reps')).toBeUndefined();
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});
