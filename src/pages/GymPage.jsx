import { useLiveQuery } from 'dexie-react-hooks';
import { X } from 'lucide-react';
import Session from '../components/Session.jsx';
import WorkoutRow from '../components/WorkoutRow.jsx';
import { db } from '../db/db.js';
import useSessionStore from '../store/sessionStore.js';
import { showToast } from '../store/toastStore.js';
import { friendlyDate } from '../utils/dateKey.js';
import {
  deleteRoutine, exercisesOfRoutine, exercisesOfWorkout, newestFirst, repeatable, restoreRoutine,
} from '../utils/workouts.js';

export default function GymPage() {
  const session = useSessionStore((s) => s.session);
  const start = useSessionStore((s) => s.start);
  const workouts = useLiveQuery(async () => newestFirst(await db.workouts.toArray()), []);
  const routines = useLiveQuery(() => db.templates.toArray(), []);

  if (session) return <Session session={session} />;
  if (!workouts || !routines) return null;

  async function removeRoutine(routine) {
    const snapshot = await deleteRoutine(routine.id);
    showToast(`Deleted ${routine.name}`, { label: 'Undo', run: () => restoreRoutine(snapshot) });
  }

  return (
    <>
      <h1>Gym</h1>
      <button type="button" className="primary" onClick={() => start()}>Start empty workout</button>

      {workouts.length > 0 && (
        <section className="card stack">
          <h2>Do it again</h2>
          {repeatable(workouts).map((w) => (
            <button
              type="button" key={w.id} className="row"
              onClick={async () => start({ name: w.name, exercises: await exercisesOfWorkout(w.id) })}
            >
              <span>{w.name || 'Workout'}</span>
              <span className="soft">{friendlyDate(w.date)}</span>
            </button>
          ))}
        </section>
      )}

      {routines.length > 0 && (
        <details className="card">
          <summary>Saved routines ({routines.length})</summary>
          {routines.map((r) => (
            <div key={r.id} className="split">
              <button
                type="button" className="row"
                onClick={async () => start({ name: r.name, templateId: r.id, exercises: await exercisesOfRoutine(r.id) })}
              >
                {r.name}
              </button>
              <button type="button" className="icon" aria-label={`Delete ${r.name}`} onClick={() => removeRoutine(r)}>
                <X size={18} />
              </button>
            </div>
          ))}
        </details>
      )}

      {workouts.length > 0 && <History workouts={workouts} />}
    </>
  );
}

function History({ workouts }) {
  return (
    <section>
      <h2>History</h2>
      {workouts.slice(0, 20).map((w) => <WorkoutRow key={w.id} workout={w} />)}
      {workouts.length > 20 && (
        <details className="older">
          <summary>{workouts.length - 20} older</summary>
          {workouts.slice(20).map((w) => <WorkoutRow key={w.id} workout={w} />)}
        </details>
      )}
    </section>
  );
}
