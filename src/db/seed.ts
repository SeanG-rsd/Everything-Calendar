import type { ModuleCategory } from '@/api/types';
import { TAB_DEFINITIONS } from '@/lib/tabs';

import type { DataStore } from './types';

const DEFAULT_MODULES: readonly (readonly [string, ModuleCategory])[] = [
  ['To-Dos', 'list'],
  ['Long-Term Goals', 'list'],
  ['Daily Diet', 'totals'],
  ['Water', 'totals'],
  ['Daily Goals', 'totals'],
  ['Daily Workout', 'totals'],
  ['Savings Goals', 'totals'],
  ['Projects', 'list'],
  ['Weight', 'totals'],
  ['Year Goals', 'list'],
];

interface SeedEntry {
  status: string;
  payload: Record<string, unknown>;
}

const DEFAULT_ENTRIES: Readonly<Record<string, readonly SeedEntry[]>> = {
  'To-Dos': [
    { status: 'active', payload: { title: 'Buy groceries' } },
    { status: 'done', payload: { title: 'Reply to emails' } },
    { status: 'active', payload: { title: 'Walk the dog' } },
  ],
  'Long-Term Goals': [
    { status: 'active', payload: { title: 'Learn to play guitar' } },
    { status: 'active', payload: { title: 'Run a half marathon' } },
  ],
  'Daily Diet': [
    { status: 'active', payload: { kind: 'goal', amount: 2000 } },
    { status: 'active', payload: { name: 'Banana', calories: 105 } },
    { status: 'active', payload: { name: 'Grilled chicken breast', calories: 231 } },
    { status: 'active', payload: { calories: 350 } },
  ],
  Water: [
    { status: 'active', payload: { kind: 'goal', amount: 2000 } },
    { status: 'active', payload: { amountMl: 250 } },
    { status: 'active', payload: { amountMl: 500 } },
  ],
  'Daily Goals': [
    { status: 'active', payload: { title: 'Read 20 pages', target: 20, current: 20, unit: 'pages' } },
    { status: 'active', payload: { title: 'Meditate', target: 10, current: 5, unit: 'min' } },
  ],
  'Daily Workout': [
    { status: 'active', payload: { kind: 'day', name: 'Push' } },
    { status: 'active', payload: { kind: 'day', name: 'Pull' } },
    { status: 'active', payload: { kind: 'day', name: 'Legs' } },
    { status: 'active', payload: { kind: 'template', day: 'Push', title: 'Bench Press', targetSets: 3, targetReps: 8 } },
    { status: 'active', payload: { kind: 'template', day: 'Push', title: 'Overhead Press', targetSets: 3, targetReps: 8 } },
    {
      status: 'active',
      payload: { kind: 'template', day: 'Push', title: 'Triceps Pushdown', targetSets: 3, targetReps: 12 },
    },
    { status: 'active', payload: { kind: 'template', day: 'Pull', title: 'Deadlift', targetSets: 3, targetReps: 5 } },
    { status: 'active', payload: { kind: 'template', day: 'Pull', title: 'Pull-ups', targetSets: 3, targetReps: 8 } },
    { status: 'active', payload: { kind: 'template', day: 'Pull', title: 'Barbell Row', targetSets: 3, targetReps: 8 } },
    { status: 'active', payload: { kind: 'template', day: 'Legs', title: 'Squat', targetSets: 3, targetReps: 5 } },
    { status: 'active', payload: { kind: 'template', day: 'Legs', title: 'Leg Press', targetSets: 3, targetReps: 10 } },
    { status: 'active', payload: { kind: 'template', day: 'Legs', title: 'Calf Raise', targetSets: 3, targetReps: 15 } },
  ],
  'Savings Goals': [
    { status: 'active', payload: { title: 'Emergency Fund', target: 5000, current: 1200 } },
    { status: 'active', payload: { title: 'New Laptop', target: 1500, current: 600 } },
    { status: 'active', payload: { title: 'Vacation', target: 3000, current: 450 } },
  ],
  Projects: [
    {
      status: 'in-progress',
      payload: {
        kind: 'project',
        title: 'Everything Calendar',
        description: 'Personal calendar & habit-tracking app.',
        notes: '',
      },
    },
  ],
};

export async function ensureDefaultModules(store: DataStore): Promise<void> {
  const existingNames = new Set((await store.listModules()).map((module) => module.name));

  for (const [name, category] of DEFAULT_MODULES) {
    if (existingNames.has(name)) continue;

    // Only newly-created modules get seed entries — once a module exists, its
    // entries are the user's, so this must not re-add them after the user
    // deletes them all (this runs on every app launch, not just first launch).
    const module = await store.insertModule({ name, category, schema_definition: {} });
    for (const seed of DEFAULT_ENTRIES[name] ?? []) {
      await store.insertEntry({ module_id: module.id, status: seed.status, payload: seed.payload });
    }
  }
}

/**
 * Idempotent by tab_key (mirrors ensureDefaultModules): only fills in tabs
 * that don't have a preference row yet, so a future new tab backfills its
 * default placement without disturbing a user's already-customized layout.
 */
export async function ensureDefaultTabPreferences(store: DataStore): Promise<void> {
  const existing = await store.listTabPreferences();
  const existingKeys = new Set(existing.map((p) => p.tab_key));
  const missing = TAB_DEFINITIONS.filter((def) => !existingKeys.has(def.key));
  if (missing.length === 0) return;

  await store.saveTabPreferences([
    ...existing.map((p) => ({ tab_key: p.tab_key, in_bottom_nav: p.in_bottom_nav, sort_order: p.sort_order })),
    ...missing.map((def) => ({
      tab_key: def.key,
      in_bottom_nav: def.defaultInBottomNav,
      sort_order: def.defaultSortOrder,
    })),
  ]);
}

const ALL_ENTRIES_LIMIT = 10_000;

/**
 * One-time migration for installs that created their "Daily Workout" module
 * before rotation days (payload.kind === 'day', see lib/workoutDays.ts)
 * existed as their own entries — the day names used to live only implicitly,
 * as the `day` field on template entries. Backfills a `day` entry for every
 * distinct day name still referenced by a template so those workouts keep
 * showing up in the rotation. No-ops once any `day` entry exists, so it never
 * re-adds a day the user has since deleted.
 */
export async function ensureWorkoutDaySeeds(store: DataStore): Promise<void> {
  const module = (await store.listModules()).find((m) => m.name === 'Daily Workout');
  if (!module) return;

  const entries = await store.listEntries({ module_id: module.id, limit: ALL_ENTRIES_LIMIT });
  if (entries.some((entry) => entry.payload.kind === 'day')) return;

  const legacyDayNames: string[] = [];
  for (const entry of entries) {
    const day = entry.payload.day;
    if (entry.payload.kind === 'template' && typeof day === 'string' && !legacyDayNames.includes(day)) {
      legacyDayNames.push(day);
    }
  }

  for (const name of legacyDayNames) {
    await store.insertEntry({ module_id: module.id, status: 'active', payload: { kind: 'day', name } });
  }
}

const HOMEWORK_COLUMN_NAME = 'Homework';

/**
 * Homework used to be a second list beside To-Dos; the Tasks tab is now one
 * board, so its tasks move into a "Homework" column there. Sections it had of
 * its own don't survive as columns — each task keeps the section's name in its
 * description instead. Nothing is left behind to move once it has run, so it
 * no-ops on every later launch and never brings back a column since deleted.
 */
export async function moveHomeworkIntoBoard(store: DataStore): Promise<void> {
  const homework = await store.getModuleByName('Homework');
  const todos = await store.getModuleByName('To-Dos');
  if (!homework || !todos) return;

  const entries = await store.listEntries({ module_id: homework.id, limit: ALL_ENTRIES_LIMIT });
  const isBookkeeping = (kind: unknown) => kind === 'section' || kind === 'prefs';
  const tasks = entries.filter((entry) => !isBookkeeping(entry.payload.kind));

  if (tasks.length > 0) {
    const existing = await store.listEntries({ module_id: todos.id, limit: ALL_ENTRIES_LIMIT });
    const column =
      existing.find((e) => e.payload.kind === 'section' && e.payload.name === HOMEWORK_COLUMN_NAME) ??
      (await store.insertEntry({
        module_id: todos.id,
        payload: { kind: 'section', name: HOMEWORK_COLUMN_NAME },
      }));

    for (const task of tasks) {
      const { sectionId, ...payload } = task.payload;
      const oldSection = entries.find((e) => e.payload.kind === 'section' && e.id === sectionId);
      await store.insertEntry({
        module_id: todos.id,
        status: task.status,
        payload: {
          ...(oldSection ? { description: oldSection.payload.name } : {}),
          ...payload,
          sectionId: column.id,
        },
      });
      await store.deleteEntry(task.id);
    }
  }

  // Only once every task is safely across: the old sections and preferences.
  for (const entry of entries) {
    if (isBookkeeping(entry.payload.kind)) await store.deleteEntry(entry.id);
  }
}
