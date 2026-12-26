import { toISODate, addDaysISO, getWeekday, getWeekStartISO, getMonthKey } from "../utils/date.js";

/**
 * Pure Habit Engine.
 * Supports daily, weekly, monthly, and custom weekday schedules,
 * binary / quantity / time targets, paused habits, streaks, success rates, and heatmap data.
 */

export function isHabitDueOnDate(habit, dateISO) {
  if (!habit || habit.paused) return false;
  if (habit.createdAt && dateISO < habit.createdAt.slice(0, 10)) {
    // Allow logging retroactively too; due check considers active period
    return habit.frequency !== "custom" ? true : (habit.daysOfWeek || []).includes(getWeekday(dateISO));
  }
  if (habit.frequency === "custom") {
    return Array.isArray(habit.daysOfWeek) && habit.daysOfWeek.includes(getWeekday(dateISO));
  }
  return true;
}

export function getHabitProgressOnDate(habit, dateISO) {
  if (!habit) return { value: 0, target: 1, completed: false, ratio: 0 };
  const target = Math.max(1, Number(habit.targetValue) || 1);
  const logVal = habit.logs?.[dateISO];
  const inCompleted = Array.isArray(habit.completedDates) && habit.completedDates.includes(dateISO);
  const value = logVal !== undefined ? Number(logVal) : (inCompleted ? target : 0);
  const completed = value >= target;
  return { value, target, completed, ratio: Math.min(1, value / target) };
}

export function setHabitValueForDate(habit, dateISO, newValue) {
  const target = Math.max(1, Number(habit.targetValue) || 1);
  const val = Math.max(0, Number(newValue) || 0);
  const logs = { ...(habit.logs || {}) };
  let completedDates = Array.isArray(habit.completedDates) ? [...habit.completedDates] : [];

  if (val > 0) {
    logs[dateISO] = val;
  } else {
    delete logs[dateISO];
  }

  const isDone = val >= target;
  if (isDone && !completedDates.includes(dateISO)) {
    completedDates.push(dateISO);
    completedDates.sort();
  } else if (!isDone && completedDates.includes(dateISO)) {
    completedDates = completedDates.filter((d) => d !== dateISO);
  }

  return { ...habit, logs, completedDates, wasDone: isDone };
}

export function getWeeklyCompletionCount(habit, refDateISO = toISODate(), weekStartsOn = 1) {
  const start = getWeekStartISO(refDateISO, weekStartsOn);
  let count = 0;
  for (let i = 0; i < 7; i++) {
    if (getHabitProgressOnDate(habit, addDaysISO(start, i)).completed) count++;
  }
  return count;
}

export function getMonthlyCompletionCount(habit, refDateISO = toISODate()) {
  const mk = getMonthKey(refDateISO);
  return (habit.completedDates || []).filter((d) => d.startsWith(mk)).length;
}

export function calculateHabitStreaks(habit, todayISO = toISODate()) {
  if (!habit) return { current: 0, best: 0 };
  const doneSet = new Set(habit.completedDates || []);
  const sorted = [...doneSet].sort();

  // Best streak
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of sorted) {
    if (prev && addDaysISO(prev, 1) === d) {
      run++;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = d;
  }

  // Current streak: check daily/custom schedules
  if (habit.frequency === "weekly") {
    let weeks = 0;
    const target = Math.max(1, Number(habit.weeklyTarget) || 3);
    let cursor = getWeekStartISO(todayISO, 1);
    // Allow current week to still be in progress
    if (getWeeklyCompletionCount(habit, cursor, 1) < target) {
      cursor = addDaysISO(cursor, -7);
    }
    for (let i = 0; i < 104; i++) {
      if (getWeeklyCompletionCount(habit, cursor, 1) >= target) {
        weeks++;
        cursor = addDaysISO(cursor, -7);
      } else {
        break;
      }
    }
    return { current: weeks, best: Math.max(best > 0 ? 1 : 0, weeks), unit: "w" };
  }

  let current = 0;
  let cursor = doneSet.has(todayISO) ? todayISO : addDaysISO(todayISO, -1);

  for (let i = 0; i < 730; i++) {
    if (habit.frequency === "custom" && !isHabitDueOnDate({ ...habit, paused: false }, cursor)) {
      cursor = addDaysISO(cursor, -1);
      continue;
    }
    if (doneSet.has(cursor)) {
      current++;
      cursor = addDaysISO(cursor, -1);
    } else {
      break;
    }
  }

  return { current, best, unit: "d" };
}

export function calculateHabitSuccessRate(habit, days = 30, todayISO = toISODate()) {
  if (!habit) return 0;
  let due = 0;
  let done = 0;
  for (let i = 0; i < days; i++) {
    const d = addDaysISO(todayISO, -i);
    if (habit.frequency === "custom" && !isHabitDueOnDate({ ...habit, paused: false }, d)) continue;
    due++;
    if (getHabitProgressOnDate(habit, d).completed) done++;
  }
  if (habit.frequency === "weekly") {
    const targetPerWeek = Math.max(1, Number(habit.weeklyTarget) || 5);
    const weeks = Math.max(1, days / 7);
    return Math.min(100, Math.round((done / (targetPerWeek * weeks)) * 100));
  }
  return due > 0 ? Math.round((done / due) * 100) : 0;
}

export function buildHeatmapData(habits = [], days = 84, todayISO = toISODate()) {
  const active = habits.filter((h) => !h.paused);
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDaysISO(todayISO, -i);
    if (active.length === 0) {
      out.push({ date, completed: 0, total: 0, ratio: 0 });
      continue;
    }
    let due = 0;
    let done = 0;
    for (const h of active) {
      if (!isHabitDueOnDate(h, date)) continue;
      due++;
      if (getHabitProgressOnDate(h, date).completed) done++;
    }
    out.push({ date, completed: done, total: due, ratio: due > 0 ? done / due : 0 });
  }
  return out;
}
