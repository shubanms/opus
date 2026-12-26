import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { X } from 'lucide-react';
import ExercisePicker from './ExercisePicker.jsx';
import SetForm from './SetForm.jsx';
import SetLine from './SetLine.jsx';
import { db } from '../db/db.js';
import useSessionStore from '../store/sessionStore.js';
import useSettingsStore from '../store/settingsStore.js';
import { showToast } from '../store/toastStore.js';
import { friendlyDate, todayKey } from '../utils/dateKey.js';
import { describeSet } from '../utils/sets.js';
import { hasSets, lastSetAt } from '../utils/workoutSession.js';
import { lastSetsFor, saveSession } from '../utils/workouts.js';

/** Time since the last set: rest without a timer to set. */
function Rest({ since }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  if (s > 20 * 60) return null;
  return <p className="rest" role="timer">Rest {Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</p>;
}

function Exercise({ exercise }) {
  const { exerciseId, name, sets } = exercise;
  const unit = useSettingsStore((s) => s.unit);
  const { session, logSet, updateSet, removeSet, removeExercise, putBackExercise } = useSessionStore();
  const info = useLiveQuery(async () => {
    const [row, last] = await Promise.all([db.exercises.get(exerciseId), lastSetsFor(exerciseId)]);
    return { last, isCardio: row?.equipment === 'cardio' };
  }, [exerciseId]);
  if (!info) return null;

  const { last, isCardio } = info;
  // Start from the set you just did, or the matching one from last time.
  const prefill = sets.at(-1) ?? last[0];
  const undo = { label: 'Undo', run: () => putBackExercise(session, exerciseId) };

  return (
    <section className="card">
      <div className="split">
        <h2>{name}</h2>
        <button
          type="button" className="icon" aria-label={`Remove ${name}`}
          onClick={() => { removeExercise(exerciseId); showToast(`Removed ${name}`, undo); }}
        >
          <X size={18} />
        </button>
      </div>
      {last.length > 0 && <p className="hint">Last time: {last.map((s) => describeSet(s, unit)).join(', ')}</p>}
      {sets.map((s) => (
        <SetLine
          key={s.uid} set={s} name={name}
          onSave={(data) => updateSet(exerciseId, s.uid, data)}
          onDelete={() => { removeSet(exerciseId, s.setNumber); showToast('Set deleted', undo); }}
        />
      ))}
      <SetForm key={sets.length} initial={prefill} isCardio={isCardio} name={name} submitLabel="Log" onSubmit={(data) => logSet(exerciseId, data)} />
    </section>
  );
}

export default function Session({ session }) {
  const { rename, addExercise, clear, putBack } = useSessionStore();
  const [picking, setPicking] = useState(session.exercises.length === 0);
  const [saving, setSaving] = useState(false);
  const startDay = todayKey(new Date(session.startedAt));
  const lastSet = lastSetAt(session);

  async function finish() {
    setSaving(true);
    try {
      await saveSession(session);
      clear(session);
      showToast('Workout saved. Nice work.');
    } catch (err) {
      console.error('Saving the workout failed:', err);
      showToast('Could not save. Your workout is still here, try again.');
      setSaving(false);
    }
  }

  function discard() {
    const snapshot = clear();
    if (hasSets(snapshot)) showToast('Workout discarded', { label: 'Undo', run: () => putBack(snapshot) });
  }

  return (
    <>
      <input
        className="title" aria-label="Workout name" value={session.name}
        onFocus={(e) => e.target.select()} onChange={(e) => rename(e.target.value)}
      />
      {startDay !== todayKey() && <p className="hint">Started {friendlyDate(startDay)}. It will be saved on that day.</p>}

      {session.exercises.map((e) => <Exercise key={e.exerciseId} exercise={e} />)}

      {picking ? (
        <ExercisePicker
          exclude={session.exercises.map((e) => e.exerciseId)}
          onPick={(e) => { addExercise(e); setPicking(false); }}
          onClose={() => setPicking(false)}
        />
      ) : (
        <button type="button" onClick={() => setPicking(true)}>Add exercise</button>
      )}

      {lastSet && <Rest since={lastSet} />}
      <button type="button" className="primary" disabled={saving || !hasSets(session)} onClick={finish}>Finish workout</button>
      <button type="button" className="link danger" disabled={saving} onClick={discard}>Discard</button>
    </>
  );
}
