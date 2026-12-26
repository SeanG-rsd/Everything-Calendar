import { openSqliteStore } from './sqliteStore';
import { ensureDefaultModules, ensureDefaultTabPreferences, ensureWorkoutDaySeeds, moveHomeworkIntoBoard } from './seed';
import { resetStaleDailyProgress } from './dailyReset';
import type { DataStore } from './types';

let storePromise: Promise<DataStore> | null = null;

async function initStore(): Promise<DataStore> {
  const store = await openSqliteStore();
  await ensureDefaultModules(store);
  await ensureDefaultTabPreferences(store);
  await ensureWorkoutDaySeeds(store);
  // Reset before the move: it sweeps tasks finished on an earlier day, and moving one
  // restarts its updated_at, which would keep it around for another day.
  await resetStaleDailyProgress(store);
  await moveHomeworkIntoBoard(store);
  return store;
}

export function getStore(): Promise<DataStore> {
  if (!storePromise) {
    storePromise = initStore();
  }
  return storePromise;
}
