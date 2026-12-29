import { ModulesProvider } from '@/modules/ModulesContext';
import { createMemoryStore } from '@/db/testUtils';
import type { DataStore } from '@/db/types';
import { todayIso } from '@/lib/date';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { TaskBoardView } from '../TaskBoardView';

let mockStore: DataStore;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/db/client', () => ({ getStore: async () => mockStore }));

// Its worklets need the native runtime; the row inside is what's under test.
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({
  __esModule: true,
  default: ({ children }: { children: unknown }) => children,
  SwipeDirection: { LEFT: 'left', RIGHT: 'right' },
}));

jest.setTimeout(30_000);

let moduleId: number;
let projectsId: number;
const all = () => mockStore.listEntries({ module_id: moduleId, limit: 100 });
const add = (payload: Record<string, unknown>) => mockStore.insertEntry({ module_id: moduleId, payload });
const addToProjects = (payload: Record<string, unknown>) =>
  mockStore.insertEntry({ module_id: projectsId, payload });
const allInProjects = () => mockStore.listEntries({ module_id: projectsId, limit: 100 });

beforeEach(async () => {
  mockStore = createMemoryStore();
  moduleId = (await mockStore.insertModule({ name: 'To-Dos', category: 'list' })).id;
  projectsId = (await mockStore.insertModule({ name: 'Projects', category: 'list' })).id;
  mockPush.mockClear();
});

async function open() {
  await render(
    <ModulesProvider>
      <TaskBoardView />
    </ModulesProvider>,
  );
  await screen.findByText('Add section');
}

it('puts each section in its own column', async () => {
  const homework = await add({ kind: 'section', name: 'Homework' });
  await add({ title: 'Essay', sectionId: homework.id });
  await add({ title: 'Buy milk' });
  await add({ title: 'Lost task', sectionId: 999 });
  await open();
  for (const text of ['General', 'Homework', 'Essay', 'Buy milk', 'Lost task']) expect(screen.getByText(text)).toBeTruthy();
});

it('completes a task from its circle', async () => {
  await add({ title: 'Buy milk' });
  await open();
  await fireEvent.press(screen.getByLabelText('Complete Buy milk'));
  await waitFor(async () => expect((await all())[0].status).toBe('done'));
});

it('quick-adds with a date, time and priority', async () => {
  await open();
  await fireEvent.press(screen.getAllByLabelText('Add task')[0]);
  await fireEvent.changeText(screen.getByPlaceholderText(/Call mom/), 'Dentist today 5pm p1');
  await fireEvent(screen.getByPlaceholderText(/Call mom/), 'submitEditing');
  await waitFor(async () =>
    expect((await all())[0]?.payload).toEqual({ title: 'Dentist', dueDate: todayIso(), dueTime: '17:00', priority: 'high' }),
  );
});

it('moves a held task to another section', async () => {
  const homework = await add({ kind: 'section', name: 'Homework' });
  const task = await add({ title: 'Essay' });
  await open();
  await fireEvent(screen.getByText('Essay'), 'longPress');
  await screen.findByText('Move to section');
  await fireEvent.press(screen.getAllByText('Homework').at(-1)!);
  await waitFor(async () => expect((await mockStore.getEntry(task.id))!.payload.sectionId).toBe(homework.id));
});

it('saves edits from the task page', async () => {
  const task = await add({ title: 'Essay' });
  await open();
  await fireEvent.press(screen.getByText('Essay'));
  await fireEvent.changeText(await screen.findByLabelText('Description'), 'Two pages');
  await fireEvent.changeText(screen.getByPlaceholderText('Add subtask'), 'Outline');
  await fireEvent.press(screen.getByText('P2'));
  await fireEvent.press(screen.getByText('Done'));
  await waitFor(async () =>
    expect((await mockStore.getEntry(task.id))!.payload).toMatchObject({
      title: 'Essay', description: 'Two pages', priority: 'medium', subtasks: [{ title: 'Outline', done: false }],
    }),
  );
});

it('lists overdue tasks in Today', async () => {
  await add({ title: 'Late', dueDate: '2020-01-01' });
  await add({ title: 'Someday' });
  await open();
  await fireEvent.press(screen.getByText('Today'));
  expect(await screen.findByText('Overdue')).toBeTruthy();
  expect(screen.getByText('Late')).toBeTruthy();
  expect(screen.queryByText('Someday')).toBeNull();
});

describe('project to-dos', () => {
  it('gives each project with to-dos a column that opens it', async () => {
    const shed = await addToProjects({ kind: 'project', title: 'Build shed' });
    await addToProjects({ kind: 'task', projectId: shed.id, title: 'Buy timber' });
    await addToProjects({ kind: 'project', title: 'Empty project' });
    const old = await addToProjects({ kind: 'project', title: 'Old project', archived: true });
    await addToProjects({ kind: 'task', projectId: old.id, title: 'Leftover' });
    await open();
    expect(await screen.findByText('Buy timber')).toBeTruthy();
    for (const text of ['Empty project', 'Old project', 'Leftover']) expect(screen.queryByText(text)).toBeNull();
    await fireEvent.press(screen.getByLabelText('Open Build shed'));
    expect(mockPush).toHaveBeenCalledWith(`/project/${shed.id}`);
  });

  it('completes one in place, and lists it in Today under its project', async () => {
    const shed = await addToProjects({ kind: 'project', title: 'Build shed' });
    const task = await addToProjects({ kind: 'task', projectId: shed.id, title: 'Buy timber', dueDate: todayIso() });
    await open();
    await screen.findByText('Buy timber');
    await fireEvent.press(screen.getByRole('tab', { name: /Today/ }));
    expect(await screen.findByText('# Build shed')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Complete Buy timber'));
    await waitFor(async () => expect((await mockStore.getEntry(task.id))!.status).toBe('done'));
  });

  it('quick-adds into a project', async () => {
    const shed = await addToProjects({ kind: 'project', title: 'Build shed' });
    await open();
    await fireEvent.press(screen.getAllByLabelText('Add task')[0]);
    await fireEvent.press(await screen.findByText('Build shed'));
    await fireEvent.changeText(screen.getByPlaceholderText(/Call mom/), 'Buy timber p1');
    await fireEvent(screen.getByPlaceholderText(/Call mom/), 'submitEditing');
    await waitFor(async () =>
      expect((await allInProjects())[1]?.payload).toEqual({
        kind: 'task', projectId: shed.id, title: 'Buy timber', priority: 'high',
      }),
    );
    expect(await all()).toEqual([]);
  });

  it('moves a to-do into a project and back out without leaving a copy', async () => {
    const shed = await addToProjects({ kind: 'project', title: 'Build shed' });
    await add({ title: 'Buy timber', priority: 'high' });
    await open();

    await fireEvent(screen.getByText('Buy timber'), 'longPress');
    await fireEvent.press(await screen.findByText('Build shed'));
    await waitFor(async () => expect(await all()).toEqual([]));
    expect((await allInProjects())[1].payload).toEqual({
      kind: 'task', projectId: shed.id, title: 'Buy timber', priority: 'high',
    });

    await fireEvent(await screen.findByText('Buy timber'), 'longPress');
    await screen.findByText('Move to section');
    await fireEvent.press(screen.getAllByText('General').at(-1)!);
    await waitFor(async () => expect(await allInProjects()).toHaveLength(1));
    expect((await all())[0].payload).toEqual({ title: 'Buy timber', priority: 'high' });
  });
});

it('labels effort on project to-dos only', async () => {
  const project = await addToProjects({ kind: 'project', title: 'Shed' });
  await addToProjects({ kind: 'task', projectId: project.id, title: 'Dig footings', effort: 'hard' });
  await add({ title: 'Buy milk' });
  await open();
  expect(await screen.findByText('Hard')).toBeTruthy();

  await fireEvent.press(screen.getByText('Buy milk'));
  await screen.findByPlaceholderText('Add subtask');
  expect(screen.queryByText('Effort')).toBeNull();
  await fireEvent.press(screen.getAllByText('Done').at(-1)!);
  await waitFor(() => expect(screen.queryByPlaceholderText('Add subtask')).toBeNull());

  await fireEvent.press(screen.getAllByLabelText('Add task').at(-1)!);
  const input = () => screen.getByPlaceholderText(/Call mom/);
  await fireEvent.changeText(input(), 'Buy timber');
  expect(screen.queryByText('Effort')).toBeNull();
  await fireEvent.changeText(input(), 'Buy timber #Shed');
  await fireEvent.press(screen.getByText('Effort'));
  await fireEvent(input(), 'submitEditing');
  await waitFor(async () =>
    expect((await allInProjects()).at(-1)!.payload).toEqual({
      kind: 'task', projectId: project.id, title: 'Buy timber', effort: 'easy',
    }),
  );
});
