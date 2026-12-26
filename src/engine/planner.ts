import {
  diffDaysISO,
  getDateRangeISO,
  getWeekday,
  minutesToTime,
  timeToMinutes,
  toISODate,
} from "@/core/date";
import { roundHalf, uid } from "@/core/format";
import type {
  CalendarEvent,
  PlanWarning,
  PlannerConfig,
  PlannerReport,
  StudySession,
  Task,
} from "@/types/momentum";

export function doesEventOccurOnDate(ev: CalendarEvent, dateISO: string): boolean {
  if (!ev?.date || dateISO < ev.date) return false;
  if (ev.date === dateISO) return true;
  if (ev.recurrence === "daily") return true;
  if (ev.recurrence === "weekly") return getWeekday(ev.date) === getWeekday(dateISO);
  if (ev.recurrence === "monthly") return ev.date.slice(8, 10) === dateISO.slice(8, 10);
  return false;
}

export function getBlockedIntervals(events: CalendarEvent[], dateISO: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const ev of events) {
    if (ev.blocksPlanner === false || !doesEventOccurOnDate(ev, dateISO)) continue;
    const s = timeToMinutes(ev.startTime || "09:00");
    const e = timeToMinutes(ev.endTime || "10:00");
    if (e > s) out.push([s, e]);
  }
  return out;
}

export function getAvailableUnitsForDate(params: {
  dateISO: string;
  dailyCapacity: Record<string, number>;
  weekdayCapacity: Record<number, number>;
  events: CalendarEvent[];
}): number {
  const { dateISO, dailyCapacity, weekdayCapacity, events } = params;
  const hasOverride = Object.prototype.hasOwnProperty.call(dailyCapacity, dateISO);
  const raw = hasOverride ? Number(dailyCapacity[dateISO]) : Number(weekdayCapacity[getWeekday(dateISO)] ?? 2);
  const baseHours = Number.isFinite(raw) ? Math.max(0, raw) : 0;
  const blockedMin = getBlockedIntervals(events, dateISO).reduce((acc, [s, e]) => acc + (e - s), 0);
  return Math.floor(Math.max(0, baseHours - blockedMin / 60) * 2);
}

function findNextFreeSlot(
  durationMin: number,
  busy: Array<[number, number]>,
  startMin: number,
  endMin: number,
  breakMin: number,
): [number, number] | null {
  const sorted = [...busy].sort((a, b) => a[0] - b[0]);
  let cursor = startMin;
  for (const [bStart, bEnd] of sorted) {
    if (cursor + durationMin <= bStart) return [cursor, cursor + durationMin];
    if (bEnd + breakMin > cursor) cursor = bEnd + breakMin;
  }
  return cursor + durationMin <= endMin ? [cursor, cursor + durationMin] : null;
}

export function generateSmartSchedule(params: {
  tasks: Task[];
  sessions: StudySession[];
  events: CalendarEvent[];
  dailyCapacity: Record<string, number>;
  weekdayCapacity: Record<number, number>;
  config: Partial<PlannerConfig>;
  todayISO?: string;
}): { sessions: StudySession[]; report: PlannerReport } {
  const todayISO = params.todayISO ?? toISODate();
  const strategy = params.config.strategy ?? "balanced";
  const horizonDays = Math.max(1, Math.min(60, Number(params.config.horizonDays) || 14));
  const maxSessionUnits = Math.max(1, Math.round((Number(params.config.maxSessionHours) || 2) * 2));
  const minSessionUnits = Math.max(1, Math.round((Number(params.config.minSessionHours) || 0.5) * 2));
  const breakMin = Math.max(0, Math.min(60, Number(params.config.breakMinutes) || 15));
  const workStartMin = timeToMinutes(params.config.workStartTime || "09:00");
  const workEndMin = Math.max(workStartMin + 60, timeToMinutes(params.config.workEndTime || "21:00"));

  const horizonDates = getDateRangeISO(todayISO, horizonDays);
  const planEndISO = horizonDates[horizonDates.length - 1];

  // Never discard completed or locked sessions
  const preserved = params.sessions.filter((s) => s.done || s.locked);
  const capUnits: Record<string, number> = {};
  const usedUnits: Record<string, number> = {};
  const busyByDate: Record<string, Array<[number, number]>> = {};
  const taskEndDate: Record<string, string> = {};
  const accountedByTask: Record<string, number> = {};

  for (const d of horizonDates) {
    capUnits[d] = getAvailableUnitsForDate({
      dateISO: d,
      dailyCapacity: params.dailyCapacity,
      weekdayCapacity: params.weekdayCapacity,
      events: params.events,
    });
    usedUnits[d] = 0;
    busyByDate[d] = getBlockedIntervals(params.events, d);
  }

  for (const s of preserved) {
    const u = Math.max(1, Math.round((Number(s.hours) || 0.5) * 2));
    if (s.taskId) {
      accountedByTask[s.taskId] = (accountedByTask[s.taskId] || 0) + u;
      if (!taskEndDate[s.taskId] || s.date > taskEndDate[s.taskId]) taskEndDate[s.taskId] = s.date;
    }
    if (s.date >= todayISO && usedUnits[s.date] !== undefined) {
      usedUnits[s.date] += u;
      if (s.startTime && s.endTime) {
        busyByDate[s.date].push([timeToMinutes(s.startTime), timeToMinutes(s.endTime)]);
      }
    }
  }

  const active = params.tasks.filter((t) => !t.archived && t.status !== "done");
  const activeMap = new Map(active.map((t) => [t.id, t]));
  const score = (t: Task) => {
    const daysLeft = diffDaysISO(todayISO, t.dueDate || planEndISO);
    return { urgency: daysLeft < 0 ? -1000 + daysLeft : daysLeft, priority: t.priority, est: t.estimatedHours };
  };

  const ordered = [...active].sort((a, b) => {
    if (a.dependencyIds.includes(b.id)) return 1;
    if (b.dependencyIds.includes(a.id)) return -1;
    const sa = score(a);
    const sb = score(b);
    if (strategy === "priority") {
      if (sa.priority !== sb.priority) return sb.priority - sa.priority;
      if (sa.urgency !== sb.urgency) return sa.urgency - sb.urgency;
      return sb.est - sa.est;
    }
    if (sa.urgency !== sb.urgency) return sa.urgency - sb.urgency;
    if (sa.priority !== sb.priority) return sb.priority - sa.priority;
    return sb.est - sa.est;
  });

  const created: StudySession[] = [];
  const explanations: string[] = [];
  const warnings: PlanWarning[] = [];
  const sameDayTaskUnits: Record<string, number> = {};
  let scheduledUnits = 0;
  let overflowUnits = 0;
  let beyondHorizonHours = 0;

  for (const task of ordered) {
    const reqUnits = Math.max(1, Math.round((Number(task.estimatedHours) || 1) * 2));
    const already = accountedByTask[task.id] || 0;
    const remaining = Math.max(0, reqUnits - already);
    if (remaining === 0) {
      if (already > 0) {
        explanations.push(`"${task.title}" already has ${roundHalf(already / 2)}h completed or locked.`);
      }
      continue;
    }

    let earliest = todayISO;
    if (task.startDate && task.startDate > earliest) earliest = task.startDate;
    for (const depId of task.dependencyIds) {
      if (taskEndDate[depId] && activeMap.has(depId) && taskEndDate[depId] > earliest) {
        earliest = taskEndDate[depId];
      }
    }

    const effectiveDue = task.dueDate || planEndISO;
    const isOverdue = Boolean(task.dueDate && task.dueDate < todayISO);
    let candidateDates: string[] = [];

    if (isOverdue) {
      candidateDates = [todayISO];
      warnings.push({
        type: "overdue",
        taskId: task.id,
        title: task.title,
        message: `"${task.title}" is overdue (due ${task.dueDate}). Prioritized for today.`,
      });
    } else {
      const last = effectiveDue < planEndISO ? effectiveDue : planEndISO;
      candidateDates = horizonDates.filter((d) => d >= earliest && d <= last);
      if (candidateDates.length === 0) {
        if (earliest > planEndISO) {
          beyondHorizonHours += roundHalf(remaining / 2);
          continue;
        }
        candidateDates = [effectiveDue >= todayISO && effectiveDue <= planEndISO ? effectiveDue : todayISO];
      }
    }

    let targetUnits = remaining;
    if (strategy === "balanced" && task.dueDate && task.dueDate > planEndISO) {
      const totalDays = Math.max(1, diffDaysISO(earliest, task.dueDate) + 1);
      const ratio = Math.min(1, candidateDates.length / totalDays);
      targetUnits = Math.max(minSessionUnits, Math.ceil(remaining * ratio));
      beyondHorizonHours += roundHalf((remaining - targetUnits) / 2);
    }

    let stepIndex = preserved.filter((s) => s.taskId === task.id).length;
    let placed = 0;
    let overload = 0;
    const placedDates: string[] = [];

    for (let guard = 0; targetUnits > 0 && guard < 120; guard++) {
      const avail = candidateDates.filter((d) => capUnits[d] - usedUnits[d] >= minSessionUnits);
      let chosen: string;
      let overCapacity = false;

      if (avail.length > 0) {
        if (strategy === "balanced") {
          avail.sort((a, b) => {
            const sa = (sameDayTaskUnits[`${task.id}|${a}`] || 0) > 0 ? 1 : 0;
            const sb = (sameDayTaskUnits[`${task.id}|${b}`] || 0) > 0 ? 1 : 0;
            if (sa !== sb) return sa - sb;
            const ua = usedUnits[a] / Math.max(1, capUnits[a]);
            const ub = usedUnits[b] / Math.max(1, capUnits[b]);
            return Math.abs(ua - ub) > 0.01 ? ua - ub : a.localeCompare(b);
          });
        }
        chosen = avail[0];
      } else {
        overCapacity = true;
        const nonZero = candidateDates.filter((d) => capUnits[d] > 0);
        const pool = nonZero.length ? nonZero : candidateDates;
        pool.sort((a, b) => usedUnits[a] - usedUnits[b]);
        chosen = pool[0];
      }

      const free = Math.max(0, capUnits[chosen] - usedUnits[chosen]);
      const sesUnits = overCapacity
        ? Math.min(maxSessionUnits, targetUnits)
        : Math.min(maxSessionUnits, targetUnits, free);
      if (sesUnits <= 0) break;

      const slot = findNextFreeSlot(sesUnits * 30, busyByDate[chosen] || [], workStartMin, workEndMin, breakMin);
      const startTime = slot ? minutesToTime(slot[0]) : "";
      const endTime = slot ? minutesToTime(slot[1]) : "";
      if (slot) busyByDate[chosen].push(slot);

      created.push({
        id: uid("ses"),
        taskId: task.id,
        title: `${task.title} · Part ${stepIndex + 1}`,
        date: chosen,
        startTime,
        endTime,
        hours: sesUnits / 2,
        actualMinutes: 0,
        kind: task.category === "Work" ? "work" : "study",
        stepIndex,
        locked: false,
        done: false,
        overCapacity,
        reason: overCapacity ? "exceeds available capacity" : `${strategy} strategy`,
      });

      usedUnits[chosen] += sesUnits;
      sameDayTaskUnits[`${task.id}|${chosen}`] = (sameDayTaskUnits[`${task.id}|${chosen}`] || 0) + sesUnits;
      if (!taskEndDate[task.id] || chosen > taskEndDate[task.id]) taskEndDate[task.id] = chosen;
      if (!placedDates.includes(chosen)) placedDates.push(chosen);
      placed += sesUnits;
      scheduledUnits += sesUnits;
      if (overCapacity) {
        overload += sesUnits;
        overflowUnits += sesUnits;
      }
      targetUnits -= sesUnits;
      stepIndex++;
    }

    if (placed > 0) {
      explanations.push(`Scheduled ${roundHalf(placed / 2)}h of "${task.title}" across ${placedDates.length} day(s).`);
    }
    if (overload > 0) {
      warnings.push({
        type: "overload",
        taskId: task.id,
        title: task.title,
        shortHours: roundHalf(overload / 2),
        message: `"${task.title}" exceeds capacity by ${roundHalf(overload / 2)}h before ${effectiveDue}.`,
      });
    }
  }

  const sessions = [...preserved, ...created].sort(
    (a, b) => a.date.localeCompare(b.date) || (a.startTime || "99:99").localeCompare(b.startTime || "99:99"),
  );

  return {
    sessions,
    report: {
      plannedAt: new Date().toISOString(),
      strategy,
      horizonDays,
      scheduledHours: roundHalf(scheduledUnits / 2),
      overflowHours: roundHalf(overflowUnits / 2),
      beyondHorizonHours: roundHalf(beyondHorizonHours),
      preservedCount: preserved.length,
      newCount: created.length,
      explanations,
      warnings,
    },
  };
}

export function rescheduleMissedSessions(params: {
  sessions: StudySession[];
  todayISO?: string;
  dailyCapacity: Record<string, number>;
  weekdayCapacity: Record<number, number>;
  events: CalendarEvent[];
}): { sessions: StudySession[]; movedCount: number } {
  const todayISO = params.todayISO ?? toISODate();
  const horizon = getDateRangeISO(todayISO, 14);
  const used: Record<string, number> = {};
  for (const s of params.sessions) {
    if (s.date >= todayISO) used[s.date] = (used[s.date] || 0) + Math.round(s.hours * 2);
  }
  let movedCount = 0;
  const sessions = params.sessions.map((s) => {
    if (s.done || s.locked || s.date >= todayISO) return s;
    const units = Math.max(1, Math.round(s.hours * 2));
    let target = todayISO;
    for (const d of horizon) {
      const cap = getAvailableUnitsForDate({
        dateISO: d,
        dailyCapacity: params.dailyCapacity,
        weekdayCapacity: params.weekdayCapacity,
        events: params.events,
      });
      if (cap - (used[d] || 0) >= units) {
        target = d;
        break;
      }
    }
    used[target] = (used[target] || 0) + units;
    movedCount++;
    return { ...s, date: target, startTime: "", endTime: "", reason: `rescheduled from ${s.date}` };
  });
  return { sessions, movedCount };
}
