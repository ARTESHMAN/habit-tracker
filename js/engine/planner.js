import {
  toISODate,
  addDaysISO,
  diffDaysISO,
  getWeekday,
  timeToMinutes,
  minutesToTime,
  getDateRangeISO
} from "../utils/date.js";
import { roundHalf, uid } from "../utils/format.js";

/**
 * Pure Smart Scheduling Engine.
 * Works internally in integer half-hour units (1 unit = 30 min) to prevent floating-point drift.
 * Guarantees:
 *  - Preserves ALL completed sessions and locked sessions (zero silent loss).
 *  - Respects weekday capacities AND per-date capacity overrides (including 0h unavailable days).
 *  - Accounts for blocking fixed calendar events (one-off and recurring).
 *  - Respects task dependencies (schedules dependent tasks after prerequisites where possible).
 *  - Splits large tasks into sessions <= maxSessionHours with configurable breaks.
 *  - Explains every scheduling decision and warns explicitly on impossible schedules.
 */

export function doesEventOccurOnDate(ev, dateISO) {
  if (!ev || !ev.date) return false;
  if (dateISO < ev.date) return false;
  if (ev.date === dateISO) return true;
  if (ev.recurrence === "daily") return true;
  if (ev.recurrence === "weekly") return getWeekday(ev.date) === getWeekday(dateISO);
  if (ev.recurrence === "monthly") return ev.date.slice(8, 10) === dateISO.slice(8, 10);
  return false;
}

export function getBlockedMinutesForDate(events, dateISO) {
  if (!Array.isArray(events)) return 0;
  let total = 0;
  for (const ev of events) {
    if (ev.blocksPlanner === false) continue;
    if (!doesEventOccurOnDate(ev, dateISO)) continue;
    const start = timeToMinutes(ev.startTime || "09:00");
    const end = timeToMinutes(ev.endTime || "10:00");
    if (end > start) total += (end - start);
  }
  return total;
}

export function getAvailableUnitsForDate({ dateISO, dailyCapacity = {}, weekdayCapacity = {}, events = [] }) {
  const hasOverride = Object.prototype.hasOwnProperty.call(dailyCapacity, dateISO);
  const rawHours = hasOverride
    ? Number(dailyCapacity[dateISO])
    : Number(weekdayCapacity[getWeekday(dateISO)] ?? 2);
  const baseHours = Number.isFinite(rawHours) ? Math.max(0, rawHours) : 0;
  const blockedHours = getBlockedMinutesForDate(events, dateISO) / 60;
  const effectiveHours = Math.max(0, baseHours - blockedHours);
  return Math.floor(effectiveHours * 2); // half-hour units
}

function getBlockedIntervals(events, dateISO) {
  const intervals = [];
  for (const ev of events || []) {
    if (ev.blocksPlanner === false) continue;
    if (!doesEventOccurOnDate(ev, dateISO)) continue;
    const start = timeToMinutes(ev.startTime || "09:00");
    const end = timeToMinutes(ev.endTime || "10:00");
    if (end > start) intervals.push([start, end]);
  }
  return intervals;
}

function findNextFreeSlot(dateISO, durationMin, busyIntervals, workStartMin, workEndMin, breakMin) {
  const sorted = [...busyIntervals].sort((a, b) => a[0] - b[0]);
  let cursor = workStartMin;
  for (const [bStart, bEnd] of sorted) {
    if (cursor + durationMin <= bStart) {
      return [cursor, cursor + durationMin];
    }
    if (bEnd + breakMin > cursor) {
      cursor = bEnd + breakMin;
    }
  }
  if (cursor + durationMin <= workEndMin) {
    return [cursor, cursor + durationMin];
  }
  return null;
}

export function generateSmartSchedule({
  tasks = [],
  sessions = [],
  events = [],
  dailyCapacity = {},
  weekdayCapacity = {},
  config = {},
  todayISO = toISODate()
}) {
  const strategy = ["balanced", "urgency", "priority"].includes(config.strategy) ? config.strategy : "balanced";
  const horizonDays = Math.max(1, Math.min(60, Number(config.horizonDays) || 14));
  const maxSessionUnits = Math.max(1, Math.round((Number(config.maxSessionHours) || 2) * 2));
  const minSessionUnits = Math.max(1, Math.round((Number(config.minSessionHours) || 0.5) * 2));
  const breakMin = Math.max(0, Math.min(60, Number(config.breakMinutes) || 15));
  const workStartMin = timeToMinutes(config.workStartTime || "09:00");
  const workEndMin = Math.max(workStartMin + 60, timeToMinutes(config.workEndTime || "21:00"));

  const horizonDates = getDateRangeISO(todayISO, horizonDays);
  const planEndISO = horizonDates[horizonDates.length - 1];

  // 1. NEVER discard completed or locked sessions!
  const preservedSessions = sessions.filter((s) => s.done || s.locked);

  // Track already-used units and busy time intervals per date
  const usedUnitsByDate = {};
  const capacityUnitsByDate = {};
  const busyByDate = {};
  const taskEndDateMap = {}; // taskId -> latest scheduled date (for dependency ordering)
  const accountedUnitsByTask = {}; // completed + locked hours already planned for task

  for (const dateISO of horizonDates) {
    capacityUnitsByDate[dateISO] = getAvailableUnitsForDate({
      dateISO,
      dailyCapacity,
      weekdayCapacity,
      events
    });
    usedUnitsByDate[dateISO] = 0;
    busyByDate[dateISO] = getBlockedIntervals(events, dateISO);
  }

  for (const s of preservedSessions) {
    const units = Math.max(1, Math.round((Number(s.hours) || 0.5) * 2));
    if (s.taskId) {
      accountedUnitsByTask[s.taskId] = (accountedUnitsByTask[s.taskId] || 0) + units;
      if (!taskEndDateMap[s.taskId] || s.date > taskEndDateMap[s.taskId]) {
        taskEndDateMap[s.taskId] = s.date;
      }
    }
    // Locked future sessions consume capacity; completed sessions on today consume today's remaining capacity too
    if (s.date >= todayISO && usedUnitsByDate[s.date] !== undefined) {
      usedUnitsByDate[s.date] += units;
      if (s.startTime && s.endTime) {
        busyByDate[s.date].push([timeToMinutes(s.startTime), timeToMinutes(s.endTime)]);
      }
    }
  }

  // 2. Select eligible active tasks (non-archived, not done)
  const activeTasks = tasks.filter((t) => !t.archived && t.status !== "done");
  const activeMap = new Map(activeTasks.map((t) => [t.id, t]));

  // Topological boost so prerequisites sort earlier when urgency ties
  const sortScore = (t) => {
    const due = t.dueDate || planEndISO;
    const daysLeft = diffDaysISO(todayISO, due);
    const urgencyRank = daysLeft < 0 ? -1000 + daysLeft : daysLeft;
    return { urgencyRank, priority: Number(t.priority) || 2, est: Number(t.estimatedHours) || 1 };
  };

  const orderedTasks = [...activeTasks].sort((a, b) => {
    // Respect direct dependency if A depends on B
    if (a.dependencyIds?.includes(b.id)) return 1;
    if (b.dependencyIds?.includes(a.id)) return -1;

    const sa = sortScore(a);
    const sb = sortScore(b);
    if (strategy === "priority") {
      if (sa.priority !== sb.priority) return sb.priority - sa.priority;
      if (sa.urgencyRank !== sb.urgencyRank) return sa.urgencyRank - sb.urgencyRank;
      return sb.est - sa.est;
    }
    if (sa.urgencyRank !== sb.urgencyRank) return sa.urgencyRank - sb.urgencyRank;
    if (sa.priority !== sb.priority) return sb.priority - sa.priority;
    return sb.est - sa.est;
  });

  const newSessions = [];
  const explanations = [];
  const warnings = [];
  const taskSessionsPerDate = {}; // `${taskId}|${dateISO}` -> units

  let totalScheduledUnits = 0;
  let totalUnscheduledUnits = 0;
  let beyondHorizonHours = 0;

  for (const task of orderedTasks) {
    const requiredUnits = Math.max(1, Math.round((Number(task.estimatedHours) || 1) * 2));
    const alreadyDoneOrLocked = accountedUnitsByTask[task.id] || 0;
    let remainingUnits = Math.max(0, requiredUnits - alreadyDoneOrLocked);

    if (remainingUnits === 0) {
      if (alreadyDoneOrLocked > 0) {
        explanations.push(`"${task.title}" already has ${roundHalf(alreadyDoneOrLocked / 2)}h completed or locked — skipped duplicate scheduling.`);
      }
      continue;
    }

    // Earliest allowed date: max(today, task.startDate, prerequisite end dates)
    let earliestISO = todayISO;
    if (task.startDate && task.startDate > earliestISO) earliestISO = task.startDate;
    for (const depId of task.dependencyIds || []) {
      const depEnd = taskEndDateMap[depId];
      if (depEnd && activeMap.has(depId)) {
        const afterDep = addDaysISO(depEnd, 0);
        if (afterDep > earliestISO) earliestISO = afterDep;
      }
    }

    const effectiveDue = task.dueDate || planEndISO;
    const isOverdue = Boolean(task.dueDate && task.dueDate < todayISO);

    // Build candidate dates within horizon
    let candidateDates = [];
    if (isOverdue) {
      candidateDates = [todayISO];
      warnings.push({
        type: "overdue",
        taskId: task.id,
        title: task.title,
        message: `"${task.title}" is overdue (due ${task.dueDate}). Prioritized for today.`
      });
    } else {
      const lastISO = effectiveDue < planEndISO ? effectiveDue : planEndISO;
      candidateDates = horizonDates.filter((d) => d >= earliestISO && d <= lastISO);
      if (candidateDates.length === 0) {
        if (earliestISO > planEndISO) {
          beyondHorizonHours += roundHalf(remainingUnits / 2);
          explanations.push(`"${task.title}" starts on ${earliestISO}, beyond this ${horizonDays}-day window.`);
          continue;
        }
        candidateDates = [effectiveDue >= todayISO && effectiveDue <= planEndISO ? effectiveDue : todayISO];
      }
    }

    // Proportional allocation for tasks due far beyond the horizon (balanced mode)
    let targetUnitsInWindow = remainingUnits;
    if (strategy === "balanced" && task.dueDate && task.dueDate > planEndISO) {
      const totalDaysToDue = Math.max(1, diffDaysISO(earliestISO, task.dueDate) + 1);
      const windowDaysCount = Math.max(1, candidateDates.length);
      const ratio = Math.min(1, windowDaysCount / totalDaysToDue);
      targetUnitsInWindow = Math.max(minSessionUnits, Math.ceil(remainingUnits * ratio));
      const deferredUnits = remainingUnits - targetUnitsInWindow;
      if (deferredUnits > 0) {
        beyondHorizonHours += roundHalf(deferredUnits / 2);
      }
    }

    let stepIndex = preservedSessions.filter((s) => s.taskId === task.id).length;
    let taskPlacedUnits = 0;
    let taskOverloadUnits = 0;
    let placedDates = [];
    let guard = 0;

    while (targetUnitsInWindow > 0 && guard < 120) {
      guard++;
      const avail = candidateDates.filter((d) => (capacityUnitsByDate[d] || 0) - (usedUnitsByDate[d] || 0) >= minSessionUnits);

      let chosenDate = null;
      let overCapacity = false;

      if (avail.length > 0) {
        if (strategy === "balanced") {
          // Prefer days where this task isn't already stacked, then lowest utilization ratio
          avail.sort((a, b) => {
            const sameA = taskSessionsPerDate[`${task.id}|${a}`] || 0;
            const sameB = taskSessionsPerDate[`${task.id}|${b}`] || 0;
            if ((sameA > 0) !== (sameB > 0)) return sameA > 0 ? 1 : -1;
            const capA = Math.max(1, capacityUnitsByDate[a] || 1);
            const capB = Math.max(1, capacityUnitsByDate[b] || 1);
            const utilA = (usedUnitsByDate[a] || 0) / capA;
            const utilB = (usedUnitsByDate[b] || 0) / capB;
            if (Math.abs(utilA - utilB) > 0.01) return utilA - utilB;
            return a.localeCompare(b);
          });
          chosenDate = avail[0];
        } else {
          // Front-load earliest available date for urgency / priority
          chosenDate = avail[0];
        }
      } else {
        // Truly overloaded: pick least overloaded NON-ZERO capacity day if one exists
        overCapacity = true;
        const nonZero = candidateDates.filter((d) => (capacityUnitsByDate[d] || 0) > 0);
        const pool = nonZero.length > 0 ? nonZero : candidateDates;
        pool.sort((a, b) => (usedUnitsByDate[a] || 0) - (usedUnitsByDate[b] || 0));
        chosenDate = pool[pool.length - 1] && nonZero.length === 0 ? candidateDates[candidateDates.length - 1] : pool[0];
      }

      const freeUnits = Math.max(0, (capacityUnitsByDate[chosenDate] || 0) - (usedUnitsByDate[chosenDate] || 0));
      let sessionUnits = overCapacity
        ? Math.min(maxSessionUnits, targetUnitsInWindow)
        : Math.min(maxSessionUnits, targetUnitsInWindow, freeUnits);

      if (sessionUnits <= 0) break;

      // Avoid leaving a tiny leftover below minSessionUnits when we can fit cleanly
      const leftover = targetUnitsInWindow - sessionUnits;
      if (leftover > 0 && leftover < minSessionUnits && !overCapacity && sessionUnits + leftover <= freeUnits && sessionUnits + leftover <= maxSessionUnits) {
        sessionUnits += leftover;
      }

      // Assign concrete start/end times without overlapping fixed events or other sessions
      const durationMin = sessionUnits * 30;
      const slot = findNextFreeSlot(chosenDate, durationMin, busyByDate[chosenDate] || [], workStartMin, workEndMin, breakMin);
      const startTime = slot ? minutesToTime(slot[0]) : "";
      const endTime = slot ? minutesToTime(slot[1]) : "";
      if (slot) busyByDate[chosenDate].push(slot);

      const reasonParts = [];
      if (strategy === "balanced") reasonParts.push("balanced load");
      if (strategy === "urgency") reasonParts.push("urgent front-load");
      if (strategy === "priority") reasonParts.push(`P${5 - task.priority} priority`);
      if (overCapacity) reasonParts.push("exceeds available capacity");

      newSessions.push({
        id: uid("ses"),
        taskId: task.id,
        title: `${task.title} · Part ${stepIndex + 1}`,
        date: chosenDate,
        startTime,
        endTime,
        hours: sessionUnits / 2,
        actualMinutes: 0,
        kind: task.category === "Work" ? "work" : "study",
        stepIndex,
        locked: false,
        done: false,
        overCapacity,
        reason: reasonParts.join(" · ")
      });

      usedUnitsByDate[chosenDate] = (usedUnitsByDate[chosenDate] || 0) + sessionUnits;
      taskSessionsPerDate[`${task.id}|${chosenDate}`] = (taskSessionsPerDate[`${task.id}|${chosenDate}`] || 0) + sessionUnits;
      if (!taskEndDateMap[task.id] || chosenDate > taskEndDateMap[task.id]) {
        taskEndDateMap[task.id] = chosenDate;
      }
      if (!placedDates.includes(chosenDate)) placedDates.push(chosenDate);

      taskPlacedUnits += sessionUnits;
      totalScheduledUnits += sessionUnits;
      if (overCapacity) {
        taskOverloadUnits += sessionUnits;
        totalUnscheduledUnits += sessionUnits;
      }
      targetUnitsInWindow -= sessionUnits;
      stepIndex++;
    }

    if (taskPlacedUnits > 0) {
      explanations.push(
        `Scheduled ${roundHalf(taskPlacedUnits / 2)}h of "${task.title}" across ${placedDates.length} day(s) (${strategy} mode).`
      );
    }

    if (taskOverloadUnits > 0) {
      warnings.push({
        type: "overload",
        taskId: task.id,
        title: task.title,
        shortHours: roundHalf(taskOverloadUnits / 2),
        message: `"${task.title}" exceeds available capacity by ${roundHalf(taskOverloadUnits / 2)}h before ${effectiveDue}. Consider raising daily hours or adjusting deadline.`
      });
    }
  }

  const allSessions = [...preservedSessions, ...newSessions].sort((a, b) => {
    const dc = a.date.localeCompare(b.date);
    if (dc !== 0) return dc;
    return (a.startTime || "99:99").localeCompare(b.startTime || "99:99");
  });

  const report = {
    plannedAt: new Date().toISOString(),
    strategy,
    horizonDays,
    scheduledHours: roundHalf(totalScheduledUnits / 2),
    overflowHours: roundHalf(totalUnscheduledUnits / 2),
    beyondHorizonHours: roundHalf(beyondHorizonHours),
    preservedCount: preservedSessions.length,
    newCount: newSessions.length,
    explanations,
    warnings
  };

  return { sessions: allSessions, report };
}

/**
 * Reschedule incomplete past sessions forward to today or the next available day
 * without discarding completed sessions.
 */
export function rescheduleMissedSessions({ sessions = [], todayISO = toISODate(), dailyCapacity = {}, weekdayCapacity = {}, events = [] }) {
  let movedCount = 0;
  const horizon = getDateRangeISO(todayISO, 14);
  const used = {};
  for (const s of sessions) {
    if (s.date >= todayISO) {
      used[s.date] = (used[s.date] || 0) + Math.round((Number(s.hours) || 0.5) * 2);
    }
  }

  const updated = sessions.map((s) => {
    if (s.done || s.locked || s.date >= todayISO) return s;
    const units = Math.max(1, Math.round((Number(s.hours) || 0.5) * 2));
    let target = todayISO;
    for (const d of horizon) {
      const cap = getAvailableUnitsForDate({ dateISO: d, dailyCapacity, weekdayCapacity, events });
      if (cap - (used[d] || 0) >= units) {
        target = d;
        break;
      }
    }
    used[target] = (used[target] || 0) + units;
    movedCount++;
    return { ...s, date: target, startTime: "", endTime: "", reason: "rescheduled from " + s.date };
  });

  return { sessions: updated, movedCount };
}
