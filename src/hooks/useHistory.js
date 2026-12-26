import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.js';
import { weighIns } from '../utils/progress.js';
import { useTodayKey } from './useTodayKey.js';

/** Everything the check-in reads, live. Undefined until it has loaded. */
export function useHistory() {
  const today = useTodayKey();
  const data = useLiveQuery(async () => {
    const [logs, stats, workouts] = await Promise.all([
      db.dailyLogs.orderBy('date').toArray(),
      db.bodyStats.orderBy('date').toArray(),
      db.workouts.toArray(),
    ]);
    return { logs, points: weighIns(stats), workouts, gymDates: workouts.map((w) => w.date).filter(Boolean) };
  }, []);
  return data && { ...data, today };
}
