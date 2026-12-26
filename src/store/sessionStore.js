import { create } from 'zustand';
import {
  canRestoreSession, deserialize, hasSets, makeUid, normalizeSession, removeSetAt, renumber, sameSession, serialize,
} from '../utils/workoutSession.js';
import { cleanSet } from '../utils/sets.js';

// The workout in progress. Mirrored to localStorage on every change, so a
// locked phone or a reload never loses it.
const ACTIVE_KEY = 'opus_active_workout';
// Older versions parked an unfinished session here; pick it up if it is there.
const PARKED_KEY = 'opus_stale_workout';

function restore() {
  try {
    const active = normalizeSession(deserialize(localStorage.getItem(ACTIVE_KEY)));
    if (active) return active;
    const parked = normalizeSession(deserialize(localStorage.getItem(PARKED_KEY)));
    localStorage.removeItem(PARKED_KEY);
    if (!hasSets(parked)) return null;
    localStorage.setItem(ACTIVE_KEY, serialize(parked));
    return parked;
  } catch {
    return null;
  }
}

const useSessionStore = create((set, get) => {
  const editExercises = (fn) => {
    const s = get().session;
    if (s) set({ session: { ...s, exercises: fn(s.exercises) } });
  };
  const editSets = (exerciseId, fn) =>
    editExercises((list) => list.map((e) => (e.exerciseId === exerciseId ? { ...e, sets: fn(e.sets) } : e)));

  return {
    session: restore(),

    /** `exercises`: `[{ id, name }]` to start with. Never replaces a live session. */
    start({ name = 'Workout', templateId = null, exercises = [] } = {}) {
      if (get().session) return;
      set({
        session: {
          sid: makeUid('w'),
          name,
          templateId,
          startedAt: Date.now(),
          exercises: exercises.map((e) => ({ exerciseId: e.id, name: e.name, sets: [] })),
        },
      });
    },

    rename(name) {
      const s = get().session;
      if (s) set({ session: { ...s, name } });
    },

    addExercise({ id, name }) {
      editExercises((list) => (list.some((e) => e.exerciseId === id) ? list : [...list, { exerciseId: id, name, sets: [] }]));
    },

    removeExercise(exerciseId) {
      editExercises((list) => list.filter((e) => e.exerciseId !== exerciseId));
    },

    /** Returns false when the numbers are not a set. */
    logSet(exerciseId, data) {
      const clean = cleanSet(data);
      if (!clean) return false;
      editSets(exerciseId, (sets) => [
        ...sets,
        { ...clean, uid: makeUid('s'), setNumber: sets.length + 1, completedAt: Date.now() },
      ]);
      return true;
    },

    updateSet(exerciseId, uid, patch) {
      const current = get().session?.exercises.find((e) => e.exerciseId === exerciseId)?.sets.find((s) => s.uid === uid);
      const clean = cleanSet({ ...current, ...patch });
      if (!current || !clean) return false;
      editSets(exerciseId, (sets) => sets.map((s) => (s.uid === uid ? clean : s)));
      return true;
    },

    removeSet(exerciseId, setNumber) {
      editSets(exerciseId, (sets) => removeSetAt(sets, setNumber).sets);
    },

    /** Undo a removed set or exercise, keeping any set logged since. */
    putBackExercise(snapshot, exerciseId) {
      if (!sameSession(get().session, snapshot)) return;
      const index = snapshot.exercises.findIndex((e) => e.exerciseId === exerciseId);
      const old = snapshot.exercises[index];
      editExercises((list) => {
        const since = (list.find((e) => e.exerciseId === exerciseId)?.sets ?? []).filter((s) => !old.sets.some((o) => o.uid === s.uid));
        const others = list.filter((e) => e.exerciseId !== exerciseId);
        return [...others.slice(0, index), { ...old, sets: renumber([...old.sets, ...since]) }, ...others.slice(index)];
      });
    },

    /** End the session, returning it for an undo. With `only`, just that one. */
    clear(only = null) {
      const s = get().session;
      if (only && !sameSession(s, only)) return null;
      set({ session: null });
      return s;
    },

    /** Undo: put a session back, unless a different one has work in it. */
    putBack(snapshot) {
      if (!canRestoreSession(get().session, snapshot)) return false;
      set({ session: snapshot });
      return true;
    },
  };
});

if (typeof window !== 'undefined') {
  useSessionStore.subscribe(({ session }, prev) => {
    if (session === prev.session) return;
    try {
      if (session) localStorage.setItem(ACTIVE_KEY, serialize(session));
      else localStorage.removeItem(ACTIVE_KEY);
    } catch {
      /* storage blocked or full */
    }
  });
}

export default useSessionStore;
