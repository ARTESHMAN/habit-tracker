import { addDaysISO, getMonthKey, getWeekday, getWeekStartISO, toISODate } from "@/core/date";
import type { Habit } from "@/types/momentum";

export function isHabitDueOnDate(habit: Habit, dateISO: string): boolean {
  if (habit.paused) return false;
  if (habit.frequency === "custom") return habit.daysOfWeek.includes(getWeekday(dateISO));
  return true;
}

export function getHabitProgressOnDate(habit: Habit, dateISO: string) {
  const target = Math.max(1, Number(habit.targetValue) || 1);
  const raw = habit.logs?.[dateISO];
  const value = raw !== undefined ? Number(raw) : habit.completedDates.includes(dateISO) ? target : 0;
  return { value, target, completed: value >= target, ratio: Math.min(1, value / target) };
}

export function setHabitValueForDate(habit: Habit, dateISO: string, newValue: number): Habit {
  const target = Math.max(1, Number(habit.targetValue) || 1);
  const val = Math.max(0, Number(newValue) || 0);
  const logs = { ...habit.logs };
  if (val > 0) logs[dateISO] = val;
  else delete logs[dateISO];

  let completedDates = [...habit.completedDates];
  if (val >= target && !completedDates.includes(dateISO)) {
    completedDates.push(dateISO);
    completedDates.sort();
  } else if (val < target) {
    completedDates = completedDates.filter((d) => d !== dateISO);
  }
  return { ...habit, logs, completedDates };
}

export function getWeeklyCompletionCount(habit: Habit, refISO = toISODate(), weekStartsOn = 1): number {
  const start = getWeekStartISO(refISO, weekStartsOn);
  let count = 0;
  for (let i = 0; i < 7; i++) {
    if (getHabitProgressOnDate(habit, addDaysISO(start, i)).completed) count++;
  }
  return count;
}

export function getMonthlyCompletionCount(habit: Habit, refISO = toISODate()): number {
  const mk = getMonthKey(refISO);
  return habit.completedDates.filter((d) => d.startsWith(mk)).length;
}

export function calculateHabitStreaks(habit: Habit, todayISO = toISODate()) {
  const doneSet = new Set(habit.completedDates);
  const sorted = [...doneSet].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && addDaysISO(prev, 1) === d ? run + 1 : 1;
    if (run > best) best = run;
    prev = d;
  }

  if (habit.frequency === "weekly") {
    let weeks = 0;
    const target = Math.max(1, habit.weeklyTarget || 3);
    let cursor = getWeekStartISO(todayISO, 1);
    if (getWeeklyCompletionCount(habit, cursor, 1) < target) cursor = addDaysISO(cursor, -7);
    for (let i = 0; i < 104; i++) {
      if (getWeeklyCompletionCount(habit, cursor, 1) >= target) {
        weeks++;
        cursor = addDaysISO(cursor, -7);
      } else break;
    }
    return { current: weeks, best: Math.max(best > 0 ? 1 : 0, weeks), unit: "w" as const };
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
    } else break;
  }
  return { current, best, unit: "d" as const };
}

export function calculateHabitSuccessRate(habit: Habit, days = 30, todayISO = toISODate()): number {
  let due = 0;
  let done = 0;
  for (let i = 0; i < days; i++) {
    const d = addDaysISO(todayISO, -i);
    if (habit.frequency === "custom" && !isHabitDueOnDate({ ...habit, paused: false }, d)) continue;
    due++;
    if (getHabitProgressOnDate(habit, d).completed) done++;
  }
  if (habit.frequency === "weekly") {
    return Math.min(100, Math.round((done / (Math.max(1, habit.weeklyTarget) * Math.max(1, days / 7))) * 100));
  }
  return due > 0 ? Math.round((done / due) * 100) : 0;
}

export function buildHeatmapData(habits: Habit[], days = 80, todayISO = toISODate()) {
  const active = habits.filter((h) => !h.paused);
  const out: Array<{ date: string; completed: number; total: number; ratio: number }> = [];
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
