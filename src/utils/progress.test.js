import { describe, it, expect } from 'vitest';
import {
  checkIn, dayStatus, mondayOf, realBurn, recentAverages, trendLine, weekDays, weeklyRate, weeklySummary, weeksToGoal, weighIns,
} from './progress.js';
import { shiftKey } from './dateKey.js';

const today = '2026-12-24'; // a Thursday
const goals = { stepGoal: 8000, calorieGoal: 2000, gymGoal: 3 };
const logs = (days, row) => Array.from({ length: days }, (_, i) => ({ date: shiftKey(today, -(i + 1)), ...row }));
const weights = (days, perDay, start = 90) =>
  Array.from({ length: days + 1 }, (_, i) => ({ date: shiftKey(today, i - days), weight: start + perDay * i }));

describe('weeks', () => {
  it('start on Monday, Sundays included', () => {
    expect(mondayOf(today)).toBe('2026-12-21');
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
    expect(weekDays(today).at(-1)).toBe('2026-12-27');
  });

  it('summarises each week and leaves out empty ones', () => {
    const rows = weeklySummary({
      logs: [{ date: '2026-12-21', steps: 6000, calories: 1800 }, { date: '2026-12-22', steps: 10000 }],
      points: [{ date: '2026-12-21', weight: 80 }], gymDates: ['2026-12-22', '2026-12-22', '2026-12-01'], today,
    });
    expect(rows).toEqual([
      { monday: '2026-12-21', weight: 80, calories: 1800, steps: 8000, gym: 1 },
      { monday: '2026-11-30', weight: null, calories: null, steps: null, gym: 1 },
    ]);
  });
});

describe('dayStatus', () => {
  it('tells missed from not logged', () => {
    expect(dayStatus(undefined, goals)).toEqual({ steps: null, calories: null });
    expect(dayStatus({ steps: 0, calories: 2001 }, goals)).toEqual({ steps: false, calories: false });
    expect(dayStatus({ steps: 8000, calories: 2000 }, goals)).toEqual({ steps: true, calories: true });
    expect(dayStatus({ calories: 2000 }, { ...goals, calorieGoal: null }).calories).toBeNull();
  });
});

describe('weight', () => {
  it('weighIns sorts and drops junk', () => {
    expect(weighIns([{ date: '2026-01-02', weight: 80 }, { date: '2026-01-01', weight: 81 }, { date: '2026-01-03', weight: null }]).map((p) => p.weight)).toEqual([81, 80]);
  });

  it('the trend barely moves for one heavy day, and catches up after a gap', () => {
    const line = trendLine([{ date: '2026-01-01', weight: 80 }, { date: '2026-01-02', weight: 82 }]);
    expect(line[1].trend).toBeCloseTo(80.2);
    const gap = trendLine([{ date: '2026-01-01', weight: 80 }, { date: '2026-01-31', weight: 76 }]);
    expect(gap[1].trend).toBeLessThan(76.5);
  });

  it('rate is kg a week, and needs enough data', () => {
    expect(weeklyRate(weights(20, -0.1), today)).toBeCloseTo(-0.7);
    expect(weeklyRate(weights(5, -0.1), today)).toBeNull();
    expect(weeklyRate([], today)).toBeNull();
  });

  it('real burn is intake plus what came off', () => {
    expect(realBurn(logs(20, { calories: 2000 }), -0.7, today)).toBe(2750);
    expect(realBurn(logs(5, { calories: 2000 }), -0.7, today)).toBeNull();
    expect(realBurn(logs(20, { calories: 2000 }), null, today)).toBeNull();
  });

  it('weeks to goal only when heading there', () => {
    expect(weeksToGoal(90, 85, -0.5)).toBe(10);
    expect(weeksToGoal(90, 85, 0.5)).toBeNull();
    expect(weeksToGoal(90, null, -0.5)).toBeNull();
    expect(weeksToGoal(84, 85, -0.5)).toBeNull();
  });
});

describe('recentAverages', () => {
  it('leaves out today and counts only logged days', () => {
    const avg = recentAverages([{ date: today, steps: 1 }, ...logs(2, { steps: 5000 }), { date: shiftKey(today, -8), steps: 90000 }], today);
    expect(avg).toEqual({ steps: 5000, calories: null, stepDays: 2, calorieDays: 0 });
  });
});

describe('checkIn', () => {
  const good = { logs: logs(10, { steps: 9000, calories: 1900 }), points: weights(20, -0.05), gymDates: ['2026-12-21', '2026-12-22'], today, goals };
  const say = (patch) => checkIn({ ...good, ...patch });

  it('says so when everything is on plan', () => {
    expect(say({})).toMatchObject({ tone: 'good', text: expect.stringContaining('1 gym day to go') });
    expect(say({ gymDates: ['2026-12-21', '2026-12-22', '2026-12-23'] }).text).toContain('gym included');
  });

  it('never pushes for less when someone is eating too little or losing too fast', () => {
    expect(say({ logs: logs(10, { steps: 100, calories: 900 }) }).text).toContain('eat more');
    expect(say({ points: weights(20, -0.3) }).text).toContain('eat a little more');
  });

  it('points at yesterday when it is missing', () => {
    expect(say({ logs: good.logs.slice(1) })).toMatchObject({ day: '2026-12-23', text: "Yesterday's steps and calories are missing." });
  });

  it('calls a gym day when the week is running out', () => {
    expect(say({ gymDates: [], goals: { ...goals, gymGoal: 4 } }).text).toBe('Gym today: 4 to go and 4 days left this week.');
    // Already trained today: tomorrow still counts, today does not.
    expect(say({ gymDates: [today], goals: { ...goals, gymGoal: 4 } }).text).toContain('3 to go and 3 days');
  });

  it('names the overshoot and the walk that fixes the steps', () => {
    expect(say({ logs: logs(10, { steps: 9000, calories: 2300 }) }).text).toContain('300 kcal a day over');
    expect(say({ logs: logs(10, { steps: 6500, calories: 1900 }) }).text).toContain('A 15-minute walk');
  });

  it('asks for a weigh-in after a week without one', () => {
    expect(say({ points: [] }).text).toContain('scale');
  });

  it('welcomes a first run without scolding', () => {
    expect(checkIn({ logs: [], points: [], gymDates: [], today, goals }).tone).toBe('info');
    expect(checkIn({ logs: [{ date: today, steps: 5 }], points: [{ date: today, weight: 80 }], gymDates: [], today, goals }).text).toContain('Good start');
  });
});
