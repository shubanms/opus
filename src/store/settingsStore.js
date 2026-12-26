import { create } from 'zustand';

const KEY = 'opus_prefs';

const DEFAULTS = {
  unit: 'kg',
  // Goals. `calorieGoal` stays null until set: it should be the number
  // MyFitnessPal gave you, not one this app made up. `goalWeight` is in kg.
  stepGoal: 8000,
  calorieGoal: null,
  gymGoal: 3,
  goalWeight: null,
  // Backups. `hadData` lives in localStorage on purpose: it has to survive the
  // IndexedDB wipe it exists to detect.
  autoBackup: true,
  lastBackupAt: 0,
  lastBackupSig: '',
  hadData: false,
  lastKnownWorkouts: 0,
};

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    // Keys from older versions are kept as they are, so nothing is lost.
    return { ...DEFAULTS, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch {
    return { ...DEFAULTS };
  }
}

const useSettingsStore = create((set, get) => ({
  ...load(),

  /** Write every plain value (not the actions) to localStorage. */
  persist() {
    const values = Object.fromEntries(Object.entries(get()).filter(([, v]) => typeof v !== 'function'));
    try {
      localStorage.setItem(KEY, JSON.stringify(values));
    } catch {
      /* storage blocked or full */
    }
  },

  save(patch) {
    set(patch);
    get().persist();
  },

  /** `at` is when the copy on disk was last confirmed to match the data. */
  recordBackup(at, signature) {
    get().save({ lastBackupAt: at || Date.now(), lastBackupSig: signature || '' });
  },

  /** Remember that there was once something here (see backup.looksWiped). */
  noteData(workouts) {
    const s = get();
    if (!(workouts > 0) || (s.hadData && s.lastKnownWorkouts === workouts)) return;
    s.save({ hadData: true, lastKnownWorkouts: workouts });
  },

  /** The empty history is expected: stop the wipe alert. It re-arms itself. */
  acceptWipe() {
    get().save({ hadData: false, lastKnownWorkouts: 0 });
  },
}));

export default useSettingsStore;
