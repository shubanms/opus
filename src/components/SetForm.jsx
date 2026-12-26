import { useState } from 'react';
import useSettingsStore from '../store/settingsStore.js';
import { parseEntry } from '../utils/daily.js';
import { toDisplay, toKg } from '../utils/units.js';

/** Weight and reps (or minutes), used to log a set and to correct one. */
export default function SetForm({ initial, isCardio, name, submitLabel, onSubmit, children }) {
  const unit = useSettingsStore((s) => s.unit);
  const [weight, setWeight] = useState(initial?.weight ? String(Math.round(toDisplay(initial.weight, unit) * 10) / 10) : '');
  const [reps, setReps] = useState(initial?.reps ? String(initial.reps) : '');
  const [minutes, setMinutes] = useState(initial?.durationSec ? String(Math.round(initial.durationSec / 60)) : '');
  const [bad, setBad] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const kg = parseEntry(weight);
    const data = isCardio
      ? { isCardio: true, durationSec: Math.round((parseEntry(minutes) || 0) * 60) }
      : { weight: kg === undefined ? Number.NaN : toKg(kg, unit), reps: parseEntry(reps) };
    setBad(!(await onSubmit(data)));
  }

  const input = (label, value, set, mode) => (
    <label>
      <input
        type="text" inputMode={mode} autoComplete="off" value={value} placeholder="–"
        aria-label={`${name} ${label}`} onChange={(e) => { set(e.target.value); setBad(false); }}
      />
      <span className="unit">{label}</span>
    </label>
  );

  return (
    <form className="set-form" onSubmit={submit}>
      {isCardio ? input('min', minutes, setMinutes, 'numeric') : (
        <>
          {input(unit, weight, setWeight, 'decimal')}
          {input('reps', reps, setReps, 'numeric')}
        </>
      )}
      <button type="submit" className="primary">{submitLabel}</button>
      {children}
      {bad && <p className="error" role="alert">{isCardio ? 'Enter the minutes.' : 'Enter whole reps, and a weight if you used one.'}</p>}
    </form>
  );
}
