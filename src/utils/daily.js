// The daily check-in: weight, steps and calories. One row per local day.
//
// Weight lives in `bodyStats` and the other two in `dailyLogs`, as they always
// have. `calories` is an unindexed field, so it needed no migration.

import { db } from '../db/db.js';

/** What a real entry can be, in storage units. Wide: they catch typos. */
export const LIMITS = {
  weight: [20, 400], // kg
  steps: [0, 100000],
  calories: [0, 15000],
};

/** "9,234" → 9234, "" → null (cleared), anything unusable → undefined. */
export function parseEntry(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  // "72,4" is a decimal comma; "9,234" is a thousands separator.
  const plain = /^\d+,\d{1,2}$/.test(raw) ? raw.replace(',', '.') : raw.replace(/[,\s]/g, '');
  return /^\d+(\.\d*)?$/.test(plain) ? Number(plain) : undefined;
}

export function inLimits(field, value) {
  const [min, max] = LIMITS[field];
  return value >= min && value <= max;
}

/** Set one field for one day; null clears it. An emptied row is removed. */
export async function saveDaily(date, field, value) {
  if (value !== null && !inLimits(field, value)) return;
  const table = field === 'weight' ? db.bodyStats : db.dailyLogs;
  // A transaction, so quick keystrokes cannot create two rows for one day.
  await db.transaction('rw', table, async () => {
    const row = await table.where('date').equals(date).first();
    if (!row) {
      if (value !== null) await table.add({ date, [field]: value });
      return;
    }
    const next = { ...row, [field]: value };
    const empty = Object.entries(next).every(([k, v]) => k === 'id' || k === 'date' || v == null);
    if (empty) await table.delete(row.id);
    else await table.put(next);
  });
}
