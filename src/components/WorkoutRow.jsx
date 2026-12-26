import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import SetLine from './SetLine.jsx';
import { db } from '../db/db.js';
import { showToast } from '../store/toastStore.js';
import { friendlyDate, todayKey } from '../utils/dateKey.js';
import { deleteSet, deleteWorkout, restore, updateSet } from '../utils/workouts.js';

function Detail({ workout }) {
  const groups = useLiveQuery(async () => {
    const sets = (await db.sets.where('workoutId').equals(workout.id).toArray()).sort((a, b) => a.id - b.id);
    const byExercise = new Map();
    for (const s of sets) byExercise.set(s.exerciseId, [...(byExercise.get(s.exerciseId) ?? []), s]);
    const rows = await db.exercises.bulkGet([...byExercise.keys()]);
    return [...byExercise.values()].map((list, i) => ({ id: list[0].exerciseId, name: rows[i]?.name ?? 'Exercise', sets: list }));
  }, [workout.id]);
  if (!groups) return null;

  async function remove(message, action) {
    const snapshot = await action;
    if (snapshot) showToast(message, { label: 'Undo', run: () => restore(snapshot) });
  }

  return (
    <div className="stack">
      <label className="field">
        Name
        <input value={workout.name ?? ''} onChange={(e) => db.workouts.update(workout.id, { name: e.target.value })} />
      </label>
      <label className="field">
        Date
        <input
          type="date" max={todayKey()} value={workout.date}
          onChange={(e) => { if (e.target.value && e.target.value <= todayKey()) db.workouts.update(workout.id, { date: e.target.value }); }}
        />
      </label>
      {groups.map((g) => (
        <div key={g.id}>
          <h3>{g.name}</h3>
          {g.sets.map((s) => (
            <SetLine key={s.id} set={s} name={g.name} onSave={(data) => updateSet(s, data)} onDelete={() => remove('Set deleted', deleteSet(s))} />
          ))}
        </div>
      ))}
      <button type="button" className="link danger" onClick={() => remove('Workout deleted', deleteWorkout(workout.id))}>
        Delete workout
      </button>
    </div>
  );
}

export default function WorkoutRow({ workout }) {
  const [open, setOpen] = useState(false);
  const minutes = Math.round((workout.duration ?? 0) / 60);
  return (
    <details className="card workout" onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}>
      <summary>
        <span>{workout.name || 'Workout'}</span>
        <span className="soft">{friendlyDate(workout.date)} · {workout.totalSets ?? 0} sets{minutes ? ` · ${minutes} min` : ''}</span>
      </summary>
      {open && <Detail workout={workout} />}
    </details>
  );
}
