import { createMemoryStore } from '@/db/testUtils';
import { ensureDefaultModules } from '@/db/seed';
import type { DataStore } from '@/db/types';
import { ModulesProvider } from '@/modules/ModulesContext';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { YearGoalsView } from '../YearGoalsView';

let mockStore: DataStore;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/db/client', () => ({ getStore: async () => mockStore }));

jest.setTimeout(30_000);

it('adds a goal and counts it up', async () => {
  mockStore = createMemoryStore();
  await ensureDefaultModules(mockStore);
  const module = (await mockStore.getModuleByName('Year Goals'))!;
  await render(
    <ModulesProvider>
      <YearGoalsView />
    </ModulesProvider>,
  );

  await fireEvent.press(await screen.findByText('Add goal'));
  await fireEvent.changeText(screen.getByPlaceholderText('e.g. Read 24 books'), 'Read more');
  await fireEvent.changeText(screen.getByPlaceholderText('24'), '4');
  await fireEvent.press(screen.getByText('Done'));

  await fireEvent.press(await screen.findByLabelText('Add one to Read more'));
  await screen.findByText('1 / 4');
  await waitFor(async () =>
    expect((await mockStore.listEntries({ module_id: module.id }))[0].payload).toMatchObject({ year: 2027, current: 1, target: 4 }),
  );
});
