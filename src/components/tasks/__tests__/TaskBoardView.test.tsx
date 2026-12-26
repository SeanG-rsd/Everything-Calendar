import { ModulesProvider } from '@/modules/ModulesContext';
import { createMemoryStore } from '@/db/testUtils';
import type { DataStore } from '@/db/types';
import { todayIso } from '@/lib/date';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { TaskBoardView } from '../TaskBoardView';

let mockStore: DataStore;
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
const all = () => mockStore.listEntries({ module_id: moduleId, limit: 100 });
const add = (payload: Record<string, unknown>) => mockStore.insertEntry({ module_id: moduleId, payload });

beforeEach(async () => {
  mockStore = createMemoryStore();
  moduleId = (await mockStore.insertModule({ name: 'To-Dos', category: 'list' })).id;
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
