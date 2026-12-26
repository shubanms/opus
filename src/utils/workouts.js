// Saving, editing and deleting workouts. Every destructive change returns a
// snapshot that `restore` takes back.

import { db } from '../db/db.js';
import useSettingsStore from '../store/settingsStore.js';
import { todayKey } from './dateKey.js';
import { cleanSet, totals } from './sets.js';
import { suggestEndAt } from './workoutSession.js';

async function bodyweightNow() {
  const row = await db.bodyStats.orderBy('date').reverse().filter((r) => r.weight > 0).first();
  return row?.weight ?? null;
}

async function totalsFor(sets, bodyweightKg) {
  const rows = await db.exercises.where('id').anyOf([...new Set(sets.map((s) => s.exerciseId))]).toArray();
  const bodyweightIds = new Set(rows.filter((e) => e.equipment === 'bodyweight').map((e) => e.id));
  return totals(sets, { bodyweightKg, bodyweightIds });
}

/**
 * Save a finished session in one transaction. Returns the workout id, or null
 * if nothing was logged. Saving the same session twice (a double tap) returns
 * the row that is already there.
 */
export async function saveSession(session, now = Date.now()) {
  const sets = session.exercises.flatMap((e) => e.sets.map((s) => ({ ...s, exerciseId: e.exerciseId })));
  if (!sets.length) return null;
  return db.transaction('rw', [db.workouts, db.sets, db.exercises, db.bodyStats], async () => {
    const saved = await db.workouts.filter((w) => w.sessionId === session.sid).first();
    if (saved) return saved.id;
    // Forgot to tap Finish? The workout ended at the last set, not now.
    const end = suggestEndAt(session, now) ?? now;
    const bodyweightKg = await bodyweightNow();
    const id = await db.workouts.add({
      // The day it started, so a session past midnight stays on its evening.
      date: todayKey(new Date(session.startedAt)),
      sessionId: session.sid,
      startedAt: session.startedAt,
      createdAt: now,
      templateId: session.templateId ?? null,
      name: session.name?.trim() || 'Workout',
      status: 'completed',
      duration: Math.max(0, Math.round((end - session.startedAt) / 1000)),
      bodyweightKg,
      ...(await totalsFor(sets, bodyweightKg)),
    });
    await db.sets.bulkAdd(sets.map(({ uid: _uid, ...s }) => ({ ...s, workoutId: id })));
    return id;
  });
}

async function refreshTotals(workoutId) {
  const workout = await db.workouts.get(workoutId);
  if (!workout) return;
  const sets = await db.sets.where('workoutId').equals(workoutId).toArray();
  await db.workouts.update(workoutId, await totalsFor(sets, workout.bodyweightKg));
}

export async function deleteWorkout(id) {
  const workout = await db.workouts.get(id);
  if (!workout) return null;
  const [sets, energyLogs, prs] = await Promise.all([
    db.sets.where('workoutId').equals(id).toArray(),
    db.energyLogs.where('workoutId').equals(id).toArray(),
    db.prs.filter((p) => p.workoutId === id).toArray(),
  ]);
  // Emptying your own history is not a browser wipe: say so before it happens.
  if ((await db.workouts.count()) <= 1) useSettingsStore.getState().acceptWipe();
  await db.transaction('rw', [db.workouts, db.sets, db.energyLogs, db.prs], async () => {
    await db.sets.bulkDelete(sets.map((r) => r.id));
    await db.energyLogs.bulkDelete(energyLogs.map((r) => r.id));
    await db.prs.bulkDelete(prs.map((r) => r.id));
    await db.workouts.delete(id);
  });
  return { workout, sets, energyLogs, prs };
}

/** Undo a `deleteWorkout` or `deleteSet`. */
export async function restore({ workout, sets, energyLogs = [], prs = [] }) {
  await db.transaction('rw', [db.workouts, db.sets, db.energyLogs, db.prs, db.exercises], async () => {
    await db.workouts.put(workout);
    await db.sets.bulkPut(sets);
    if (energyLogs.length) await db.energyLogs.bulkPut(energyLogs);
    if (prs.length) await db.prs.bulkPut(prs);
    await refreshTotals(workout.id);
  });
}

/** Correct a saved set. Returns false when the numbers are not a set. */
export async function updateSet(set, patch) {
  const next = cleanSet({ ...set, ...patch });
  if (!next) return false;
  await db.sets.put(next);
  await refreshTotals(set.workoutId);
  return true;
}

/** Delete a saved set; the last one takes its workout with it. */
export async function deleteSet(set) {
  if ((await db.sets.where('workoutId').equals(set.workoutId).count()) <= 1) return deleteWorkout(set.workoutId);
  const workout = await db.workouts.get(set.workoutId);
  await db.sets.delete(set.id);
  await refreshTotals(set.workoutId);
  return { workout, sets: [set] };
}

/** The sets from the last time this exercise was done, in order. */
export async function lastSetsFor(exerciseId) {
  const sets = await db.sets.where('exerciseId').equals(exerciseId).toArray();
  const ids = [...new Set(sets.map((s) => s.workoutId))];
  const workouts = (await db.workouts.bulkGet(ids)).filter(Boolean);
  const last = newestFirst(workouts)[0];
  if (!last) return [];
  return sets.filter((s) => s.workoutId === last.id && !s.isWarmup).sort((a, b) => a.setNumber - b.setNumber);
}

export function newestFirst(workouts) {
  return [...workouts].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

/**
 * What to offer on the start screen: the last few different workouts, by name.
 * Repeating one uses whatever you did the last time, so there is no separate
 * routine to keep up to date.
 */
export function repeatable(workouts, limit = 4) {
  const seen = new Set();
  return newestFirst(workouts).filter((w) => {
    const key = (w.name ?? '').trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, limit);
}

async function named(ids) {
  const rows = await db.exercises.bulkGet([...new Set(ids)]);
  return rows.filter(Boolean).map((e) => ({ id: e.id, name: e.name }));
}

export async function exercisesOfWorkout(id) {
  const sets = await db.sets.where('workoutId').equals(id).toArray();
  return named(sets.sort((a, b) => a.id - b.id).map((s) => s.exerciseId));
}

export async function exercisesOfRoutine(id) {
  const rows = await db.templateExercises.where('templateId').equals(id).toArray();
  return named(rows.sort((a, b) => a.orderIndex - b.orderIndex).map((r) => r.exerciseId));
}

export async function deleteRoutine(id) {
  const template = await db.templates.get(id);
  const links = await db.templateExercises.where('templateId').equals(id).toArray();
  await db.transaction('rw', [db.templates, db.templateExercises], async () => {
    await db.templateExercises.bulkDelete(links.map((l) => l.id));
    await db.templates.delete(id);
  });
  return { template, links };
}

export async function restoreRoutine({ template, links }) {
  await db.transaction('rw', [db.templates, db.templateExercises], async () => {
    await db.templates.put(template);
    if (links.length) await db.templateExercises.bulkPut(links);
  });
}
