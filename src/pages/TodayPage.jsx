import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import NumberField from '../components/NumberField.jsx';
import WeekGrid from '../components/WeekGrid.jsx';
import { useHistory } from '../hooks/useHistory.js';
import { useWipedWorkouts } from '../hooks/useBackup.js';
import useSessionStore from '../store/sessionStore.js';
import useSettingsStore from '../store/settingsStore.js';
import { APPS, appLink } from '../utils/appLinks.js';
import { inLimits, parseEntry, saveDaily } from '../utils/daily.js';
import { friendlyDate, shiftKey } from '../utils/dateKey.js';
import { checkIn, weekDays } from '../utils/progress.js';
import { toDisplay, toKg } from '../utils/units.js';

const count = (v) => Math.abs(Math.round(v)).toLocaleString('en');

function OpenApp({ app }) {
  return (
    <a className="link" href={appLink(app)}>
      {APPS[app].name} <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

export default function TodayPage() {
  const history = useHistory();
  const goals = useSettingsStore();
  const session = useSessionStore((s) => s.session);
  const lost = useWipedWorkouts();
  // Null follows today, so an app left open overnight rolls over by itself.
  const [picked, setPicked] = useState(null);
  if (!history) return null;

  const { today, logs, points, gymDates } = history;
  const day = picked ?? today;
  const pick = (key) => setPicked(key === today ? null : key);
  const { unit, stepGoal, calorieGoal, gymGoal } = goals;
  const log = logs.find((l) => l.date === day);
  const weight = points.find((p) => p.date === day)?.weight;
  const lastWeight = points.filter((p) => p.date < day).at(-1)?.weight;
  const line = checkIn({ logs, points, gymDates, today, goals });
  const week = weekDays(day);
  const gymDone = new Set(gymDates.filter((d) => week.includes(d))).size;
  const shown = (kg) => Math.round(toDisplay(kg, unit) * 10) / 10;

  const parser = (field) => (text) => {
    let v = parseEntry(text);
    if (v == null) return v;
    v = field === 'weight' ? toKg(v, unit) : Math.round(v);
    return inLimits(field, v) ? v : undefined;
  };

  return (
    <>
      <header className="day-header">
        <button type="button" className="icon" aria-label="Previous day" onClick={() => pick(shiftKey(day, -1))}>
          <ChevronLeft />
        </button>
        <h1>{friendlyDate(day)}</h1>
        <button type="button" className="icon" aria-label="Next day" disabled={day >= today} onClick={() => pick(shiftKey(day, 1))}>
          <ChevronRight />
        </button>
      </header>

      {lost > 0 && (
        <section className="card warn stack" role="alert">
          <strong>Your workouts are missing</strong>
          <p>
            This phone had {lost} saved. Clearing browser data deletes them. If you have an OPUS backup in
            Downloads, restore it now.
          </p>
          <Link className="button primary" to="/settings">Restore a backup</Link>
          <button type="button" className="link" onClick={goals.acceptWipe}>Start fresh</button>
        </section>
      )}

      <section className={`card message ${line.tone}`} aria-label="Check-in">
        <p>{line.text}</p>
        {line.day && line.day !== day && (
          <button type="button" className="link" onClick={() => pick(line.day)}>Fill in yesterday</button>
        )}
      </section>

      <section className="card entries" key={day}>
        <div className="entry">
          <NumberField
            id="weight" label="Weight" unit={unit} value={weight == null ? null : shown(weight)}
            placeholder={lastWeight == null ? '–' : String(shown(lastWeight))}
            parse={parser('weight')} onSave={(v) => saveDaily(day, 'weight', v)}
            error="That does not look like a body weight."
          />
          <p className="hint">Mornings, before breakfast</p>
        </div>
        <div className="entry">
          <NumberField
            id="steps" label="Steps" value={log?.steps} parse={parser('steps')}
            onSave={(v) => saveDaily(day, 'steps', v)} error="Enter a step count up to 100,000."
          />
          <p className="hint">
            {log?.steps == null ? `Goal ${count(stepGoal)}`
              : log.steps >= stepGoal ? <span className="good">Goal reached</span>
                : `${count(stepGoal - log.steps)} to go`}
            <OpenApp app="ohealth" />
          </p>
        </div>
        <div className="entry">
          <NumberField
            id="calories" label="Calories" value={log?.calories} parse={parser('calories')}
            onSave={(v) => saveDaily(day, 'calories', v)} error="Enter the day's calories, up to 15,000."
          />
          <p className="hint">
            {!calorieGoal ? <Link className="link" to="/settings">Set your goal</Link>
              : log?.calories == null ? `Goal ${count(calorieGoal)}`
                : log.calories <= calorieGoal ? <span className="good">{count(calorieGoal - log.calories)} left</span>
                  : <span className="bad">{count(log.calories - calorieGoal)} over</span>}
            <OpenApp app="myfitnesspal" />
          </p>
        </div>
      </section>

      <Link className="button primary" to="/gym">{session ? 'Back to your workout' : 'Start a workout'}</Link>

      <section className="card">
        <h2>{week.includes(today) ? 'This week' : `Week of ${friendlyDate(week[0])}`}</h2>
        <WeekGrid days={week} today={today} selected={day} logs={logs} gymDates={gymDates} goals={goals} onPick={pick} />
        <p className="hint">Gym {gymDone} of {gymGoal}</p>
      </section>
    </>
  );
}
