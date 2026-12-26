import { Check, X } from 'lucide-react';
import { friendlyDate } from '../utils/dateKey.js';
import { dayStatus } from '../utils/progress.js';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function Mark({ hit }) {
  if (hit === true) return <span className="mark hit"><Check size={14} aria-label="Yes" /></span>;
  if (hit === false) return <span className="mark miss"><X size={14} aria-label="Missed" /></span>;
  return <span className="mark" />;
}

/** The week at a glance. Tap a day to fill it in. */
export default function WeekGrid({ days, today, selected, logs, gymDates, goals, onPick }) {
  const status = days.map((d) => dayStatus(logs.find((l) => l.date === d), goals));
  return (
    <table className="week">
      <thead>
        <tr>
          <td />
          {days.map((d, i) => (
            <th key={d} scope="col">
              <button
                type="button" aria-label={friendlyDate(d)} aria-pressed={d === selected}
                disabled={d > today} onClick={() => onPick(d)}
              >
                {LETTERS[i]}
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Steps</th>
          {/* Today is not a miss until it is over. */}
          {days.map((d, i) => <td key={d}><Mark hit={status[i].steps || (d === today ? null : status[i].steps)} /></td>)}
        </tr>
        <tr>
          <th scope="row">Calories</th>
          {days.map((d, i) => <td key={d}><Mark hit={status[i].calories} /></td>)}
        </tr>
        <tr>
          <th scope="row">Gym</th>
          {/* A day without the gym is a rest day, not a miss. */}
          {days.map((d) => <td key={d}><Mark hit={gymDates.includes(d) || null} /></td>)}
        </tr>
      </tbody>
    </table>
  );
}
