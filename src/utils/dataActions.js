import { db } from '../db/db.js';
import useSettingsStore from '../store/settingsStore.js';
import { todayKey } from './dateKey.js';
import { healCatalogue } from './catalogueDb.js';
import {
  backupFilename,
  inspectBackupText,
  parseBackupText,
  pickBackupPrefs,
  prefsFromBackup,
  rawDumpToBackup,
  slimExercises,
  snapshotsFromBackup,
  validateBackup,
} from './backup.js';

function download(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const SNAPSHOTS_KEY = 'opus_snapshots';

// Tables that never travel in a backup. Progress photos are large local-only
// blobs. `notifications` is this device's mirror of its notification settings
// for the service worker, which also stamps `lastNudge` into it — so carrying
// it changed the "has anything changed?" signature without any training, and
// wrote a new weekly file for nothing.
const EXPORT_SKIP = new Set(['photos', 'notifications']);

/**
 * Everything worth keeping, as one object.
 *
 * Split out from the download so the weekly auto-backup can build it, hash it,
 * and decide there is nothing new to write — without that, a week where you
 * did not train still drops a file in Downloads.
 *
 * Pristine stock exercises are dropped (the app puts them back at the same
 * ids); every other exercise row is kept — see `backup.slimExercises`.
 * `prefs` carries the settings and economy that live in localStorage, outside
 * `data`, so it never moves the change signature.
 */
export async function buildBackup() {
  const data = {};
  for (const t of db.tables) {
    if (EXPORT_SKIP.has(t.name)) continue;
    data[t.name] = await t.toArray();
  }
  data.exercises = slimExercises(data.exercises);
  const prefs = pickBackupPrefs(useSettingsStore.getState());
  try {
    const snapshots = JSON.parse(localStorage.getItem(SNAPSHOTS_KEY) || 'null');
    if (snapshots && typeof snapshots === 'object' && !Array.isArray(snapshots)) prefs.snapshots = snapshots;
  } catch {
    /* unreadable or unavailable — the backup is still the backup */
  }
  return { app: 'OPUS', version: 1, exportedAt: new Date().toISOString(), data, prefs };
}

/**
 * Serialise a backup for writing.
 *
 * Not pretty-printed: indentation was 36% of the file, and this is read by a
 * machine far more often than by a person. It is still plain JSON rather than
 * something compressed, because being able to open the file and see your own
 * sets in it is worth more than the last 50 KB — that inspectability is what
 * confirmed a real backup was intact when one was needed.
 */
export function serializeBackup(payload) {
  return JSON.stringify(payload);
}

function saveBackup(text, filename) {
  download(text, filename, 'application/json');
}

export async function exportData() {
  const payload = await buildBackup();
  const text = serializeBackup(payload);
  saveBackup(text, backupFilename());
  return { text, payload };
}

/**
 * Hand the backup to the OS share sheet — Drive, Keep, email, anywhere.
 *
 * Downloads survive "Delete browsing data" but not a lost phone. This is the
 * one path that puts a copy somewhere the device does not own.
 *
 * Shared as `opus-backup-….txt`, `text/plain`: Chromium's Web Share takes an
 * allowlist of file types and JSON is not on it, so the `.json` share was
 * refused on every Android phone and silently became a download. Same JSON
 * inside, and the importer reads both.
 *
 * Returns `{ outcome, payload }`: 'shared', 'cancelled' (the sheet was
 * dismissed — do nothing), 'unsupported' (no Web Share here) or 'failed'.
 */
export async function shareBackup() {
  const payload = await buildBackup();
  const file = new File([serializeBackup(payload)], backupFilename(new Date(), { ext: 'txt' }), { type: 'text/plain' });
  if (!navigator.canShare?.({ files: [file] })) return { outcome: 'unsupported', payload };
  try {
    await navigator.share({ files: [file], title: 'OPUS backup' });
    return { outcome: 'shared', payload };
  } catch (err) {
    // Dismissing the sheet is a choice, not an error to fall back from.
    return { outcome: err?.name === 'AbortError' ? 'cancelled' : 'failed', payload };
  }
}

/**
 * Look inside a backup file without restoring it, for a "restore this?"
 * preview: `{ ok, error?, exportedAt, counts: { workouts, sets,
 * customExercises, routines, … }, firstWorkout, lastWorkout, hasPrefs }`.
 * Never throws, never touches the database.
 */
export function inspectBackup(text) {
  return inspectBackupText(text);
}

/**
 * Put a backup's settings back: into the in-memory store (and from there to
 * localStorage), not straight into localStorage. The store persists itself on
 * every change, so writing storage behind its back lasted only until the next
 * `persist()` — which the wipe detector fires the moment the imported workouts
 * appear. The caller reloads afterwards either way.
 */
function restorePrefs(prefs, { hadData }) {
  try {
    useSettingsStore.setState(prefsFromBackup(prefs, { hadData }));
    useSettingsStore.getState().persist();
    const snapshots = snapshotsFromBackup(prefs);
    if (snapshots) localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(snapshots));
  } catch (err) {
    // The tables are already restored; settings are the lesser loss.
    console.error('Restoring settings from the backup failed:', err);
  }
}

/**
 * Replaces all data from a backup. Caller should reload afterwards.
 *
 * Throws, before touching anything, when the input is not an OPUS backup — it
 * used to accept any JSON, and importing another app's file cleared every
 * table and restored nothing. The replace itself is one transaction: if any of
 * it fails, none of it happened.
 *
 * Ends by healing the exercise catalogue (stock rows back at their fixed ids,
 * cardio machines rebuilt at the ids old slim backups' bouts point to), since
 * a backup only carries the rows that are the user's.
 */
export async function importData(input) {
  const parsed = parseBackupText(input);
  if (!parsed.ok) throw new Error(parsed.error);
  const backup = validateBackup(parsed.value);
  if (!backup.ok) throw new Error(backup.error);
  const { data, prefs } = backup;

  const tables = db.tables.filter((t) => !EXPORT_SKIP.has(t.name));
  await db.transaction('rw', tables, async () => {
    // Local-only tables (photos, this device's notification mirror) are kept.
    for (const t of tables) await t.clear();
    for (const t of tables) {
      const rows = data[t.name];
      if (Array.isArray(rows) && rows.length) await t.bulkAdd(rows);
    }
    await healCatalogue();
  });
  restorePrefs(prefs, { hadData: data.workouts.length > 0 });
}

/**
 * Read the database with the raw IndexedDB API — no Dexie, no version, so no
 * upgrade can be triggered — for the recovery screen to save before it
 * rebuilds. Resolves `{ version, stores: { name: rows[] } }`.
 */
export function readRawDatabase(name = 'OpusDB') {
  return new Promise((resolve, reject) => {
    let req;
    try {
      req = indexedDB.open(name);
    } catch (err) {
      reject(err);
      return;
    }
    // Only fires when the database does not exist (it would be created
    // empty): abort, so a rescue never leaves a blank database behind.
    req.onupgradeneeded = () => {
      req.transaction?.abort();
    };
    req.onerror = () => reject(req.error ?? new Error('Could not open the database'));
    req.onsuccess = () => {
      const idb = req.result;
      const names = [...idb.objectStoreNames];
      if (!names.length) {
        idb.close();
        resolve({ version: idb.version, stores: {} });
        return;
      }
      const stores = {};
      const tx = idb.transaction(names, 'readonly');
      for (const store of names) {
        const all = tx.objectStore(store).getAll();
        all.onsuccess = () => { stores[store] = all.result; };
      }
      tx.oncomplete = () => { idb.close(); resolve({ version: idb.version, stores }); };
      tx.onerror = () => { idb.close(); reject(tx.error); };
      tx.onabort = () => { idb.close(); reject(tx.error ?? new Error('Read aborted')); };
    };
  });
}

/**
 * Save whatever the database holds as a restorable file. The last thing to
 * offer before "Rebuild database" deletes it all.
 */
export async function downloadRawDump() {
  const dump = await readRawDatabase();
  const backup = rawDumpToBackup(dump);
  const rows = Object.values(backup.data).reduce((a, r) => a + r.length, 0);
  download(JSON.stringify(backup), `opus-rescue-${todayKey()}.json`, 'application/json');
  return { rows, workouts: backup.data.workouts.length };
}
