import { createMemoryStore } from '@/db/testUtils';
import type { DataStore } from '@/db/types';
import { todayIso } from '@/lib/date';
import { ModulesProvider } from '@/modules/ModulesContext';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ProjectDetailView } from '../ProjectDetailView';

let mockStore: DataStore;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/db/client', () => ({ getStore: async () => mockStore }));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn() }) }));

jest.setTimeout(30_000);

let moduleId: number;
let projectId: number;
const tasks = async () => (await mockStore.listEntries({ module_id: moduleId, limit: 100 })).slice(1);
const addTask = (payload: Record<string, unknown>) =>
  mockStore.insertEntry({ module_id: moduleId, payload: { kind: 'task', projectId, ...payload } });

beforeEach(async () => {
  mockStore = createMemoryStore();
  moduleId = (await mockStore.insertModule({ name: 'Projects', category: 'list' })).id;
  projectId = (await mockStore.insertEntry({ module_id: moduleId, payload: { kind: 'project', title: 'Shed' } })).id;
});

async function open() {
  await render(
    <ModulesProvider>
      <ProjectDetailView projectId={projectId} />
    </ModulesProvider>,
  );
  await screen.findByText('To-dos');
}

it('quick-adds one after another, with dates and priorities read from the text', async () => {
  await open();
  await fireEvent.press(screen.getByText('Add task'));
  const input = () => screen.getByPlaceholderText(/Call mom/);
  // The project is the only column, so its name stays in the page header alone.
  expect(screen.getAllByText('Shed')).toHaveLength(1);

  await fireEvent.changeText(input(), 'Buy timber today 5pm p1');
  await fireEvent(input(), 'submitEditing');
  await waitFor(async () =>
    expect((await tasks())[0]?.payload).toEqual({
      kind: 'task', projectId, title: 'Buy timber', dueDate: todayIso(), dueTime: '17:00', priority: 'high',
    }),
  );
  await waitFor(() => expect(input().props.value).toBe(''));

  await fireEvent.changeText(input(), 'Dig footings');
  await fireEvent(input(), 'submitEditing');
  await waitFor(async () => expect(await tasks()).toHaveLength(2));
});

it('opens the same task page as the board and stays in the project', async () => {
  const task = await addTask({ title: 'Buy timber', description: 'Pine' });
  await open();
  await fireEvent.press(screen.getByText('Buy timber'));
  await fireEvent.changeText(await screen.findByPlaceholderText('Add subtask'), 'Measure');
  expect(screen.queryByText('Column')).toBeNull();
  await fireEvent.press(screen.getByText('P2'));
  await fireEvent.press(screen.getAllByText('Done').at(-1)!);
  await waitFor(async () =>
    expect((await mockStore.getEntry(task.id))!.payload).toMatchObject({
      kind: 'task', projectId, description: 'Pine', priority: 'medium', subtasks: [{ title: 'Measure' }],
    }),
  );
});

it('rolls a repeating to-do on instead of finishing it', async () => {
  const task = await addTask({ title: 'Water plants', dueDate: todayIso(), repeat: 'day' });
  await open();
  await fireEvent.press(screen.getByLabelText('Complete Water plants'));
  await waitFor(async () => expect((await mockStore.getEntry(task.id))!.payload.lastCompleted).toBe(todayIso()));
  expect((await mockStore.getEntry(task.id))!.status).toBe('active');
});

it('labels a to-do with its effort when adding it, and changes it later', async () => {
  await open();
  await fireEvent.press(screen.getByText('Add task'));
  await fireEvent.changeText(screen.getByPlaceholderText(/Call mom/), 'Dig footings');
  await fireEvent.press(screen.getByText('Effort'));
  await fireEvent.press(screen.getByText('Easy'));
  await fireEvent.press(screen.getByText('Medium'));
  await fireEvent(screen.getByPlaceholderText(/Call mom/), 'submitEditing');
  await waitFor(async () =>
    expect((await tasks())[0]?.payload).toEqual({ kind: 'task', projectId, title: 'Dig footings', effort: 'hard' }),
  );
  // Back to unset for the next one, with the new row labelled behind the sheet.
  expect(await screen.findByText('Effort')).toBeTruthy();
  expect(await screen.findByText('Hard')).toBeTruthy();
});

it('changes and clears the effort from the task page', async () => {
  const task = await addTask({ title: 'Dig footings', effort: 'hard' });
  await open();
  for (const [label, effort] of [['Easy', 'easy'], ['None', null]] as const) {
    await fireEvent.press(screen.getByText('Dig footings'));
    await screen.findByPlaceholderText('Add subtask');
    await fireEvent.press(screen.getAllByText(label).at(-1)!);
    await fireEvent.press(screen.getAllByText('Done').at(-1)!);
    await waitFor(async () => expect((await mockStore.getEntry(task.id))!.payload.effort).toBe(effort));
    await waitFor(() => expect(screen.queryByPlaceholderText('Add subtask')).toBeNull());
  }
  for (const label of ['Easy', 'Medium', 'Hard']) expect(screen.queryByText(label)).toBeNull();
});
