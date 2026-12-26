import { beforeEach, describe, expect, it, vi } from 'vitest';
import { holder, installLocalStorage, resetDb } from './fakeDb.test-helper.js';

vi.mock('../db/db.js', async () => ({ db: (await import('./fakeDb.test-helper.js')).holder.db }));
installLocalStorage();

const w = await import('./workouts.js');
const { saveDaily, parseEntry } = await import('./daily.js');
const { cleanSet, describeSet } = await import('./sets.js');
const db = holder.db;

const at = new Date(2026, 11, 20, 18, 0).getTime();
const session = (over = {}) => ({
  sid: 'w1', name: 'Push', startedAt: at,
  exercises: [
    { exerciseId: 1, sets: [{ setNumber: 1, weight: 10, reps: 5, uid: 'a', completedAt: at + 60000 }] },
    { exerciseId: 3, sets: [{ setNumber: 1, weight: 60, reps: 10, uid: 'b', completedAt: at + 120000 }] },
  ],
  ...over,
});

beforeEach(async () => {
  resetDb();
  await db.exercises.bulkAdd([{ id: 1, name: 'Push-Up', equipment: 'bodyweight' }, { id: 3, name: 'Bench Press', equipment: 'barbell' }]);
  await db.bodyStats.add({ date: '2026-12-19', weight: 80 });
});

describe('saveSession', () => {
  it('stores the workout and its sets, counting bodyweight', async () => {
    const id = await w.saveSession(session(), at + 180000);
    expect(await db.workouts.get(id)).toMatchObject({ date: '2026-12-20', name: 'Push', duration: 180, totalSets: 2, totalVolume: 90 * 5 + 600 });
    expect(await db.sets.count()).toBe(2);
  });

  it('a double tap saves once', async () => {
    const [a, b] = [await w.saveSession(session()), await w.saveSession(session())];
    expect(a).toBe(b);
    expect(await db.sets.count()).toBe(2);
  });

  it('forgotten overnight: ends at the last set, on the day it started', async () => {
    const id = await w.saveSession(session(), at + 20 * 3600000);
    expect(await db.workouts.get(id)).toMatchObject({ date: '2026-12-20', duration: 120 });
  });

  it('saves nothing for an empty session', async () => {
    expect(await w.saveSession(session({ exercises: [] }))).toBeNull();
    expect(await db.workouts.count()).toBe(0);
  });
});

describe('editing history', () => {
  it('deletes a workout with everything attached, and undo restores it', async () => {
    const id = await w.saveSession(session());
    await db.prs.add({ exerciseId: 3, type: 'weight', value: 60, workoutId: id });
    const before = [await db.workouts.toArray(), await db.sets.toArray(), await db.prs.toArray()];
    const snapshot = await w.deleteWorkout(id);
    expect([await db.workouts.count(), await db.sets.count(), await db.prs.count()]).toEqual([0, 0, 0]);
    await w.restore(snapshot);
    expect([await db.workouts.toArray(), await db.sets.toArray(), await db.prs.toArray()]).toEqual(before);
  });

  it('keeps totals right through a set edit, delete and undo', async () => {
    const id = await w.saveSession(session());
    const [, bench] = await db.sets.toArray();
    expect(await w.updateSet(bench, { weight: 70, reps: 10 })).toBe(true);
    expect((await db.workouts.get(id)).totalVolume).toBe(1150);
    expect(await w.updateSet(bench, { reps: 0 })).toBe(false);
    const snapshot = await w.deleteSet(await db.sets.get(bench.id));
    expect(await db.workouts.get(id)).toMatchObject({ totalSets: 1, totalVolume: 450 });
    await w.restore(snapshot);
    expect(await db.workouts.get(id)).toMatchObject({ totalSets: 2, totalVolume: 1150 });
  });

  it('deleting the last set deletes the workout', async () => {
    await w.saveSession(session({ exercises: [session().exercises[0]] }));
    await w.deleteSet((await db.sets.toArray())[0]);
    expect(await db.workouts.count()).toBe(0);
  });
});

it('lastSetsFor finds the most recent session of a lift', async () => {
  await w.saveSession(session());
  const later = session({ sid: 'w2', startedAt: at + 86400000 });
  later.exercises[1].sets[0].weight = 65;
  await w.saveSession(later);
  expect((await w.lastSetsFor(3)).map((s) => s.weight)).toEqual([65]);
  expect(await w.lastSetsFor(99)).toEqual([]);
});

it('repeatable offers the newest of each name', () => {
  const list = [{ id: 1, name: 'Push', date: '2026-01-01' }, { id: 2, name: 'push ', date: '2026-01-05' }, { id: 3, name: 'Legs', date: '2026-01-03' }];
  expect(w.repeatable(list).map((x) => x.id)).toEqual([2, 3]);
});

describe('daily entries', () => {
  it('keeps one row a day, other fields untouched, and removes an emptied one', async () => {
    await db.dailyLogs.add({ date: '2026-12-20', water: 6 });
    await saveDaily('2026-12-20', 'steps', 9000);
    await saveDaily('2026-12-20', 'calories', 1900);
    expect(await db.dailyLogs.toArray()).toMatchObject([{ date: '2026-12-20', water: 6, steps: 9000, calories: 1900 }]);
    await saveDaily('2026-12-21', 'steps', 1);
    await saveDaily('2026-12-21', 'steps', null);
    expect(await db.dailyLogs.count()).toBe(1);
  });

  it('refuses impossible values', async () => {
    await saveDaily('2026-12-20', 'weight', 800);
    expect(await db.bodyStats.count()).toBe(1);
  });

  it('reads numbers the way people type them', () => {
    expect(['9,234', '72,4', '72.4', ' 8000 ', '1,234,567', ''].map(parseEntry)).toEqual([9234, 72.4, 72.4, 8000, 1234567, null]);
    expect(['-5', 'abc', '1.2.3'].map(parseEntry)).toEqual([undefined, undefined, undefined]);
  });
});

it('sets are validated and described', () => {
  expect(cleanSet({ weight: 60, reps: 0 })).toBeNull();
  expect(cleanSet({ weight: 60, reps: null })).toBeNull();
  expect(cleanSet({ weight: Number.NaN, reps: 5 })).toBeNull();
  expect(cleanSet({ reps: 5 })).toMatchObject({ weight: 0 });
  expect(cleanSet({ isCardio: true, durationSec: 0 })).toBeNull();
  expect(describeSet({ weight: 60, reps: 8 }, 'kg')).toBe('60 kg × 8');
  expect(describeSet({ weight: 0, reps: 8 }, 'kg')).toBe('8 reps');
  expect(describeSet({ isCardio: true, durationSec: 1800 }, 'kg')).toBe('30 min');
});
