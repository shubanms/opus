import { useState } from 'react';
import WeightChart from '../components/WeightChart.jsx';
import { useHistory } from '../hooks/useHistory.js';
import useSettingsStore from '../store/settingsStore.js';
import { shiftKey, shortDate } from '../utils/dateKey.js';
import { realBurn, trendLine, weeklyRate, weeklySummary, weeksToGoal } from '../utils/progress.js';
import { toDisplay } from '../utils/units.js';

const RANGES = [{ label: '1 month', days: 30 }, { label: '3 months', days: 90 }, { label: 'All', days: null }];
const num = (v) => (v == null ? '–' : Math.round(v).toLocaleString('en'));

function Stat({ label, value, note }) {
  return (
    <div className="stat">
      <span className="soft">{label}</span>
      <strong>{value}</strong>
      {note && <span className="hint">{note}</span>}
    </div>
  );
}

export default function ProgressPage() {
  const history = useHistory();
  const { unit, goalWeight, calorieGoal } = useSettingsStore();
  const [days, setDays] = useState(90);
  if (!history) return null;

  const { today, logs, points, gymDates } = history;
  const trend = trendLine(points);
  const visible = days ? trend.filter((p) => p.date >= shiftKey(today, -days)) : trend;
  const now = trend.at(-1)?.trend;
  const rate = weeklyRate(points, today);
  const burn = realBurn(logs, rate, today);
  const weeks = weeksToGoal(now, goalWeight, rate);
  const summary = weeklySummary({ logs, points, gymDates, today });
  const kg = (v) => (v == null ? '–' : toDisplay(v, unit).toFixed(1));

  return (
    <>
      <h1>Progress</h1>

      <section className="card">
        <h2>Weight</h2>
        <fieldset className="segments" aria-label="Range">
          {RANGES.map((r) => (
            <button key={r.label} type="button" aria-pressed={days === r.days} onClick={() => setDays(r.days)}>{r.label}</button>
          ))}
        </fieldset>
        {visible.length >= 2
          ? <WeightChart points={visible} goal={goalWeight} unit={unit} />
          : <p className="soft">Two weigh-ins in this range will start the chart.</p>}
        {visible.length >= 2 && <p className="hint">Dots are weigh-ins. Trust the line: daily jumps are mostly water.</p>}
      </section>

      <section className="card stats">
        <Stat label="Trend weight" value={now == null ? '–' : `${kg(now)} ${unit}`} note={goalWeight ? `Goal ${kg(goalWeight)}` : null} />
        <Stat
          label="Per week"
          value={rate == null ? '–' : `${rate > 0 ? '+' : ''}${toDisplay(rate, unit).toFixed(1)} ${unit}`}
          note={rate == null ? 'Needs 4 weigh-ins over 10 days' : 'Last 4 weeks'}
        />
        <Stat
          label="You really burn" value={burn == null ? '–' : `${num(burn)} kcal`}
          note={burn == null ? 'Needs 10 days of calories too'
            : calorieGoal ? `Your goal is ${num(Math.abs(burn - calorieGoal))} ${calorieGoal <= burn ? 'below' : 'above'} that` : 'A day, from your own numbers'}
        />
        <Stat label="Goal in" value={weeks == null ? '–' : `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`} note={weeks == null ? null : 'At this pace'} />
      </section>

      {summary.length > 0 && (
        <section className="card">
          <h2>Week by week</h2>
          <table className="summary">
            <thead>
              <tr><th scope="col">Week of</th><th scope="col">{unit}</th><th scope="col">kcal</th><th scope="col">Steps</th><th scope="col">Gym</th></tr>
            </thead>
            <tbody>
              {summary.map((w) => (
                <tr key={w.monday}>
                  <th scope="row">{shortDate(w.monday)}</th>
                  <td>{kg(w.weight)}</td><td>{num(w.calories)}</td><td>{num(w.steps)}</td><td>{w.gym}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hint">Daily averages for each week.</p>
        </section>
      )}
    </>
  );
}
