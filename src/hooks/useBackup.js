import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db.js';
import useSettingsStore from '../store/settingsStore.js';
import { showToast } from '../store/toastStore.js';
import { BACKUP, backupSignature, backupStatus, looksWiped, shouldBackup } from '../utils/backup.js';
import { seedDatabase } from '../utils/catalogueDb.js';
import { buildBackup, exportData, shareBackup } from '../utils/dataActions.js';

// "Delete browsing data" in Chrome erases IndexedDB, and there is no server
// copy. A file in Downloads is the only thing that survives it, so one is
// written every week in which something changed.

export async function backupNow() {
  const { payload } = await exportData();
  useSettingsStore.getState().recordBackup(Date.now(), backupSignature(payload));
}

/** Resolves 'shared', 'cancelled' or 'downloaded' (no share sheet here). */
export async function shareNow() {
  const { outcome, payload } = await shareBackup();
  if (outcome === 'cancelled') return outcome;
  if (outcome === 'shared') {
    useSettingsStore.getState().recordBackup(Date.now(), backupSignature(payload));
    return outcome;
  }
  await backupNow();
  return 'downloaded';
}

async function autoBackup() {
  // Repair first, so a broken exercise list is never what gets backed up.
  await seedDatabase();
  const { autoBackup: enabled, lastBackupAt, lastBackupSig, recordBackup } = useSettingsStore.getState();
  const status = backupStatus(lastBackupAt);
  if (!enabled || status.state === BACKUP.FRESH) return;
  const rows = await Promise.all([db.workouts.count(), db.dailyLogs.count(), db.bodyStats.count()]);
  if (!rows.some(Boolean)) return;

  const signature = backupSignature(await buildBackup());
  if (!shouldBackup({ status, signature, lastSignature: lastBackupSig })) {
    recordBackup(Date.now(), lastBackupSig);
    return;
  }
  await backupNow();
  showToast('Weekly backup saved to Downloads');
}

let started = false;

/** Once per app open. */
export function useAutoBackup() {
  useEffect(() => {
    if (started) return;
    started = true;
    autoBackup().catch((err) => console.error('Auto-backup failed:', err));
  }, []);
}

/** The number of workouts that vanished, or 0 when all is well. */
export function useWipedWorkouts() {
  const workouts = useLiveQuery(() => db.workouts.count(), []);
  const { hadData, lastKnownWorkouts, noteData } = useSettingsStore();
  useEffect(() => {
    if (workouts) noteData(workouts);
  }, [workouts, noteData]);
  if (workouts === undefined) return 0;
  return looksWiped({ onboarded: true, hadData, workouts }) ? lastKnownWorkouts : 0;
}
