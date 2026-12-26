import { useState } from 'react';
import NumberField from '../components/NumberField.jsx';
import { backupNow, shareNow } from '../hooks/useBackup.js';
import useSessionStore from '../store/sessionStore.js';
import useSettingsStore from '../store/settingsStore.js';
import { showToast } from '../store/toastStore.js';
import { backupLabel, backupStatus, describeBackup } from '../utils/backup.js';
import { inLimits, parseEntry } from '../utils/daily.js';
import { importData, inspectBackup } from '../utils/dataActions.js';
import { LOW_CALORIES } from '../utils/progress.js';
import { toDisplay, toKg } from '../utils/units.js';

/** A whole number in range. `optional` lets it be cleared. */
const whole = (min, max, optional) => (text) => {
  const v = parseEntry(text);
  if (v === null) return optional ? null : undefined;
  return Number.isInteger(v) && v >= min && v <= max ? v : undefined;
};

export default function SettingsPage() {
  const s = useSettingsStore();
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);

  async function run(action) {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      console.error(err);
      showToast(err?.message || 'That did not work. Nothing was changed.');
    }
    setBusy(false);
  }

  async function chooseFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const info = inspectBackup(text);
    if (info.ok) setPreview({ text, ...describeBackup(info) });
    else showToast(info.error);
  }

  const restoreBackup = () => run(async () => {
    await importData(preview.text);
    // An unfinished workout may point at exercises the backup does not have.
    useSessionStore.getState().clear();
    window.location.assign(import.meta.env.BASE_URL);
  });

  return (
    <>
      <h1>Settings</h1>

      <section className="card stack">
        <h2>Goals</h2>
        <NumberField
          id="calorie-goal" label="Calories a day" value={s.calorieGoal} parse={whole(800, 10000, true)}
          onSave={(calorieGoal) => s.save({ calorieGoal })} error="Enter a number from 800 to 10,000."
        />
        <p className={s.calorieGoal && s.calorieGoal < LOW_CALORIES ? 'error' : 'hint'}>
          {s.calorieGoal && s.calorieGoal < LOW_CALORIES
            ? `Under ${LOW_CALORIES.toLocaleString('en')} is very low. Check with a doctor first.`
            : 'Use the same goal as MyFitnessPal, so both apps agree.'}
        </p>
        <NumberField
          id="step-goal" label="Steps a day" value={s.stepGoal} parse={whole(500, 100000)}
          onSave={(stepGoal) => s.save({ stepGoal })} error="Enter a number from 500 to 100,000."
        />
        <NumberField
          id="gym-goal" label="Gym days a week" value={s.gymGoal} parse={whole(1, 7)}
          onSave={(gymGoal) => s.save({ gymGoal })} error="Enter a number from 1 to 7."
        />
        <NumberField
          key={s.unit} id="goal-weight" label="Goal weight" unit={s.unit}
          value={s.goalWeight == null ? null : Math.round(toDisplay(s.goalWeight, s.unit) * 10) / 10}
          parse={(text) => {
            const v = parseEntry(text);
            if (v == null) return v;
            return inLimits('weight', toKg(v, s.unit)) ? toKg(v, s.unit) : undefined;
          }}
          onSave={(goalWeight) => s.save({ goalWeight })} error="That does not look like a body weight."
        />
        <div className="field">
          <span>Units</span>
          <fieldset className="segments" aria-label="Units">
            {['kg', 'lbs'].map((u) => (
              <button key={u} type="button" aria-pressed={s.unit === u} onClick={() => s.save({ unit: u })}>{u}</button>
            ))}
          </fieldset>
        </div>
      </section>

      <details className="card">
        <summary>Connect OHealth and MyFitnessPal</summary>
        <p>Your steps can reach MyFitnessPal by themselves, through Android's Health Connect:</p>
        <ol>
          <li>In OHealth, open the data sharing settings and allow Health Connect to receive your steps.</li>
          <li>In MyFitnessPal, open Menu, then Apps &amp; Devices, and connect Health Connect.</li>
          <li>Still in MyFitnessPal, open Menu, then Steps, and choose Health Connect.</li>
        </ol>
        <p>
          OPUS is a web app, so it can't read either one. Once a day, copy your steps and calories onto the Today
          screen. Log the food's calories, not the net figure after exercise.
        </p>
      </details>

      <section className="card stack">
        <h2>Backup</h2>
        <p className="soft">
          {backupLabel(backupStatus(s.lastBackupAt))}. Everything lives on this phone only, and clearing Chrome's data
          deletes it. A backup file is your only other copy.
        </p>
        <label className="check">
          <input type="checkbox" checked={s.autoBackup} onChange={(e) => s.save({ autoBackup: e.target.checked })} />
          Save one to Downloads every week
        </label>
        <button type="button" disabled={busy} onClick={() => run(async () => { await backupNow(); showToast('Backup saved to Downloads'); })}>
          Back up now
        </button>
        <button
          type="button" disabled={busy}
          onClick={() => run(async () => { if ((await shareNow()) === 'downloaded') showToast('Backup saved to Downloads'); })}
        >
          Send a backup to Drive or email
        </button>
        {preview ? (
          <div className="stack" role="alertdialog" aria-label="Restore this backup?">
            <strong>{preview.title}</strong>
            <p className="soft">{preview.detail}. Restoring replaces everything in the app now.</p>
            <button type="button" className="primary" disabled={busy} onClick={restoreBackup}>Replace and restore</button>
            <button type="button" className="link" disabled={busy} onClick={() => setPreview(null)}>Cancel</button>
          </div>
        ) : (
          <label className="button">
            Restore a backup
            <input type="file" className="visually-hidden" accept=".json,.txt,application/json,text/plain" onChange={chooseFile} />
          </label>
        )}
      </section>
    </>
  );
}
