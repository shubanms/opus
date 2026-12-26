// What counts as a set, and what a list of sets adds up to. Pure.

import { fmtWeight } from './units.js';

/**
 * A set as it may be stored, or null. Strength sets need a whole number of
 * reps (at least 1) and a weight of zero or more; cardio needs a duration.
 */
export function cleanSet(data) {
  if (!data) return null;
  if (data.isCardio) return Number(data.durationSec) > 0 ? { ...data, weight: 0, reps: 0 } : null;
  const reps = Number(data.reps);
  const weight = Number(data.weight ?? 0);
  if (!Number.isInteger(reps) || reps < 1 || reps > 1000) return null;
  if (!Number.isFinite(weight) || weight < 0 || weight > 1000) return null;
  return { ...data, weight, reps };
}

export function describeSet(set, unit) {
  if (set.isCardio) return `${Math.round((set.durationSec || 0) / 60)} min`;
  if (!set.weight) return `${set.reps} reps`;
  return `${fmtWeight(set.weight, unit)} × ${set.reps}`;
}

/** Working-set totals. Bodyweight lifts count the person's own weight too. */
export function totals(sets, { bodyweightKg = 0, bodyweightIds = new Set() } = {}) {
  const working = sets.filter((s) => !s.isWarmup);
  const volume = working.reduce(
    (sum, s) => sum + ((bodyweightIds.has(s.exerciseId) ? bodyweightKg || 0 : 0) + (s.weight || 0)) * (s.reps || 0),
    0
  );
  return { totalSets: working.length, totalVolume: Math.round(volume) };
}
