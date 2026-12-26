import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Trash2, X } from 'lucide-react';
import { db } from '../db/db.js';
import { showToast } from '../store/toastStore.js';

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Search, tap, done. The lifts you have done before come first. */
export default function ExercisePicker({ exclude, onPick, onClose }) {
  const [query, setQuery] = useState('');
  const data = useLiveQuery(async () => {
    const [rows, sets] = await Promise.all([db.exercises.toArray(), db.sets.toArray()]);
    const uses = new Map();
    for (const s of sets) uses.set(s.exerciseId, (uses.get(s.exerciseId) ?? 0) + 1);
    rows.sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.name.localeCompare(b.name));
    return { rows, uses };
  }, []);
  if (!data) return null;

  const { rows, uses } = data;
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = rows.filter(
    (e) => !exclude.includes(e.id) && words.every((w) => `${e.name} ${e.muscleGroup} ${e.equipment}`.toLowerCase().includes(w))
  );
  const name = query.trim();
  const isNew = name && !rows.some((e) => same(e.name, name));

  async function create() {
    const id = await db.exercises.add({
      name, muscleGroup: 'other', equipment: 'other', difficulty: 'beginner',
      secondaryMuscles: [], description: '', isCustom: true, wgerId: null,
    });
    onPick({ id, name });
  }

  async function renameExercise(e) {
    const next = window.prompt('Rename exercise', e.name)?.trim();
    if (!next || next === e.name) return;
    if (rows.some((r) => r.id !== e.id && same(r.name, next))) showToast(`${next} already exists`);
    else await db.exercises.update(e.id, { name: next });
  }

  async function remove(e) {
    await db.exercises.delete(e.id);
    showToast(`Deleted ${e.name}`, { label: 'Undo', run: () => db.exercises.put(e) });
  }

  return (
    <section className="card">
      <div className="split">
        <input type="search" aria-label="Search exercises" placeholder="Search exercises" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="icon" aria-label="Close exercise list" onClick={onClose}><X size={18} /></button>
      </div>
      {isNew && <button type="button" className="row" onClick={create}>Create “{name}”</button>}
      <div className="picker">
        {matches.map((e) => (
          <div key={e.id} className="split">
            <button type="button" className="row" onClick={() => onPick(e)}>{e.name}</button>
            {e.isCustom && (
              <button type="button" className="icon" aria-label={`Rename ${e.name}`} onClick={() => renameExercise(e)}><Pencil size={16} /></button>
            )}
            {/* One with history stays: its sets would lose their name. */}
            {e.isCustom && !uses.has(e.id) && (
              <button type="button" className="icon" aria-label={`Delete ${e.name}`} onClick={() => remove(e)}><Trash2 size={16} /></button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
