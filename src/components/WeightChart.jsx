import { daysBetween, shortDate } from '../utils/dateKey.js';
import { toDisplay } from '../utils/units.js';

const W = 340;
const H = 190;
const PAD = { left: 34, right: 10, top: 12, bottom: 24 };

/** Dots are weigh-ins, the line is the trend, dashes are the goal. */
export default function WeightChart({ points, goal, unit }) {
  const first = points[0].date;
  const last = points.at(-1).date;
  const span = Math.max(1, daysBetween(first, last));
  const values = points.flatMap((p) => [p.weight, p.trend]).map((v) => toDisplay(v, unit));
  // A distant goal would flatten the line you are here to see, so it is only
  // drawn once it is close to the range of the weigh-ins.
  const target = goal ? toDisplay(goal, unit) : null;
  const nearGoal = target != null && target > Math.min(...values) - 5;
  if (nearGoal) values.push(target);
  const lo = Math.floor(Math.min(...values) - 0.5);
  const hi = Math.ceil(Math.max(...values) + 0.5);
  const x = (date) => PAD.left + (daysBetween(first, date) / span) * (W - PAD.left - PAD.right);
  const y = (v) => PAD.top + ((hi - v) / (hi - lo)) * (H - PAD.top - PAD.bottom);
  const step = Math.max(1, Math.ceil((hi - lo) / 4));
  const ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const line = points.map((p) => `${x(p.date).toFixed(1)},${y(toDisplay(p.trend, unit)).toFixed(1)}`).join(' ');
  const from = toDisplay(points[0].trend, unit).toFixed(1);
  const to = toDisplay(points.at(-1).trend, unit).toFixed(1);

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Weight trend from ${from} to ${to} ${unit}, ${shortDate(first)} to ${shortDate(last)}`}>
      {ticks.map((t) => (
        <g key={t}>
          <line className="grid" x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} />
          <text x={PAD.left - 6} y={y(t) + 4} textAnchor="end">{t}</text>
        </g>
      ))}
      {nearGoal && <line className="goal" x1={PAD.left} x2={W - PAD.right} y1={y(target)} y2={y(target)} />}
      {points.map((p) => <circle key={p.date} cx={x(p.date)} cy={y(toDisplay(p.weight, unit))} r="2.5" />)}
      <polyline points={line} />
      <text x={PAD.left} y={H - 6}>{shortDate(first)}</text>
      <text x={W - PAD.right} y={H - 6} textAnchor="end">{shortDate(last)}</text>
    </svg>
  );
}
