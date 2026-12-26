// The numbers that keep you honest: is the week on plan, is the weight really
// moving, and what is the one thing to do about it. Pure.

import { daysBetween, parseKey, shiftKey } from './dateKey.js';

/** Roughly the energy in a kilogram of body fat. */
export const KCAL_PER_KG = 7700;
/** Below this, eating less is not something to encourage without a doctor. */
export const LOW_CALORIES = 1200;
/** A brisk walk, in steps a minute. */
const STEPS_PER_MIN = 100;

const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const has = (v) => v != null && Number.isFinite(v);

export function mondayOf(key) {
  return shiftKey(key, -((parseKey(key).getDay() + 6) % 7));
}

export function weekDays(key) {
  const monday = mondayOf(key);
  return Array.from({ length: 7 }, (_, i) => shiftKey(monday, i));
}

/** true = hit, false = missed, null = not logged (or no goal to judge by). */
export function dayStatus(log, { stepGoal, calorieGoal }) {
  return {
    steps: has(log?.steps) ? log.steps >= stepGoal : null,
    calories: has(log?.calories) && calorieGoal ? log.calories <= calorieGoal : null,
  };
}

/** Averages over the `days` days before `today` (today is not finished yet). */
export function recentAverages(logs, today, days = 7) {
  const from = shiftKey(today, -days);
  const rows = logs.filter((l) => l.date >= from && l.date < today);
  const steps = rows.map((l) => l.steps).filter(has);
  const calories = rows.map((l) => l.calories).filter(has);
  return { steps: mean(steps), calories: mean(calories), stepDays: steps.length, calorieDays: calories.length };
}

/** One valid weigh-in per day, oldest first. */
export function weighIns(stats) {
  const byDay = new Map(stats.filter((s) => s.weight > 0).map((s) => [s.date, s.weight]));
  return [...byDay].map(([date, weight]) => ({ date, weight })).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * A smoothed line through the weigh-ins. Water moves the scale by a kilo from
 * day to day; the trend is the part that is you. Gaps in the diary count for
 * more, so a weigh-in after two weeks off is mostly believed.
 */
export function trendLine(points) {
  let trend = null;
  let last = null;
  return points.map(({ date, weight }) => {
    trend = last === null ? weight : trend + (1 - 0.9 ** daysBetween(last, date)) * (weight - trend);
    last = date;
    return { date, weight, trend };
  });
}

/**
 * Kilograms a week over the last four weeks (negative is losing), from a
 * straight-line fit. Null until there are 4 weigh-ins across at least 10 days:
 * anything shorter is mostly water.
 */
export function weeklyRate(points, today) {
  const recent = points.filter((p) => p.date >= shiftKey(today, -28) && p.date <= today);
  if (recent.length < 4 || daysBetween(recent[0].date, recent.at(-1).date) < 10) return null;
  const xs = recent.map((p) => daysBetween(recent[0].date, p.date));
  const mx = mean(xs);
  const my = mean(recent.map((p) => p.weight));
  const top = recent.reduce((a, p, i) => a + (xs[i] - mx) * (p.weight - my), 0);
  const bottom = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  return (top / bottom) * 7;
}

/**
 * Calories a day you really burn: what you ate, plus what the scale says came
 * off. Needs 10 logged days in the four weeks. It inherits any under-logging,
 * which is what makes it useful: a target set from it cancels that out.
 */
export function realBurn(logs, rate, today) {
  if (rate == null) return null;
  const { calories, calorieDays } = recentAverages(logs, today, 28);
  if (calorieDays < 10) return null;
  return Math.round((calories - (rate * KCAL_PER_KG) / 7) / 50) * 50;
}

/** Whole weeks to the goal at this rate, or null if not heading there. */
export function weeksToGoal(weight, goal, rate) {
  if (!has(weight) || !has(goal) || !has(rate) || Math.abs(rate) < 0.05) return null;
  const weeks = (goal - weight) / rate;
  return weeks > 0 ? Math.ceil(weeks) : null;
}

/** Week by week, newest first, leaving out weeks with nothing in them. */
export function weeklySummary({ logs, points, gymDates, today, weeks = 8 }) {
  const out = [];
  for (let i = 0; i < weeks; i += 1) {
    const days = weekDays(shiftKey(today, -7 * i));
    const inWeek = (d) => d >= days[0] && d <= days[6];
    const rows = logs.filter((l) => inWeek(l.date));
    const row = {
      monday: days[0],
      weight: mean(points.filter((p) => inWeek(p.date)).map((p) => p.weight)),
      calories: mean(rows.map((l) => l.calories).filter(has)),
      steps: mean(rows.map((l) => l.steps).filter(has)),
      gym: new Set(gymDates.filter(inWeek)).size,
    };
    if (row.weight != null || row.calories != null || row.steps != null || row.gym) out.push(row);
  }
  return out;
}

const n = (v) => Math.round(v).toLocaleString('en');

/**
 * The one thing worth saying today, most important first. Eating too little is
 * checked before anything that could push for less.
 */
export function checkIn({ logs, points, gymDates, today, goals }) {
  const { stepGoal, calorieGoal, gymGoal } = goals;
  const avg = recentAverages(logs, today);
  const rate = weeklyRate(points, today);
  const weight = points.at(-1)?.weight;

  if (rate != null && rate < -0.01 * weight) {
    return { tone: 'warn', text: 'You are losing more than 1% of your weight a week. That costs muscle: eat a little more.' };
  }
  if (avg.calorieDays >= 4 && avg.calories < LOW_CALORIES) {
    return {
      tone: 'warn',
      text: `You averaged ${n(avg.calories)} kcal this past week. If that is everything you ate, it is too low: eat more.`,
    };
  }

  if (!logs.length && !points.length) {
    return { tone: 'info', text: "Fill in today's numbers to get going. It takes half a minute." };
  }

  const yesterday = shiftKey(today, -1);
  const y = logs.find((l) => l.date === yesterday);
  const missing = [!has(y?.steps) && 'steps', !has(y?.calories) && 'calories'].filter(Boolean);
  if (missing.length && logs.some((l) => l.date < today)) {
    return { tone: 'info', text: `Yesterday's ${missing.join(' and ')} are missing.`, day: yesterday };
  }

  const days = weekDays(today);
  const done = new Set(gymDates.filter((d) => d >= days[0] && d <= today));
  const left = gymGoal - done.size;
  const daysLeft = days.filter((d) => d >= today).length - (done.has(today) ? 1 : 0);
  if (left > 0 && left === daysLeft) {
    return { tone: 'warn', text: `Gym today: ${left} to go and ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left this week.` };
  }

  if (avg.calorieDays >= 4 && calorieGoal && avg.calories > calorieGoal * 1.05) {
    return { tone: 'warn', text: `You are averaging ${n(avg.calories - calorieGoal)} kcal a day over your goal.` };
  }
  if (avg.stepDays >= 4 && avg.steps < stepGoal) {
    const short = stepGoal - avg.steps;
    const minutes = Math.max(5, Math.ceil(short / STEPS_PER_MIN / 5) * 5);
    return { tone: 'warn', text: `You are ${n(short)} steps a day short. A ${minutes}-minute walk covers it.` };
  }

  const lastWeighIn = points.at(-1)?.date;
  if (!lastWeighIn || daysBetween(lastWeighIn, today) >= 7) {
    return { tone: 'info', text: 'Step on the scale: there is no weigh-in from the last 7 days.' };
  }
  if (avg.calorieDays < 4 || avg.stepDays < 4) {
    return { tone: 'info', text: 'Good start. Log a few more days and this will tell you how you are doing.' };
  }
  return { tone: 'good', text: left > 0 ? `On plan. ${left} gym ${left === 1 ? 'day' : 'days'} to go this week.` : 'On plan, gym included. Keep going.' };
}
