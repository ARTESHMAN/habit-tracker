import assert from "node:assert/strict";
import { generateSmartSchedule, rescheduleMissedSessions, getAvailableUnitsForDate } from "../js/engine/planner.js";

export function run() {
  const today = "2026-12-26";

  // 1. Respects 0h unavailable days (never schedules on 0h day when another day exists!)
  const zeroRes = generateSmartSchedule({
    tasks: [{ id: "t1", title: "Math Exam", status: "todo", priority: 3, dueDate: "2026-12-29", estimatedHours: 4 }],
    sessions: [],
    dailyCapacity: { "2026-12-27": 0 },
    weekdayCapacity: { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 },
    config: { strategy: "balanced", horizonDays: 7, maxSessionHours: 2 },
    todayISO: today
  });
  assert.equal(zeroRes.sessions.some((s) => s.date === "2026-12-27"), false);
  assert.equal(zeroRes.report.scheduledHours, 4);
  assert.equal(zeroRes.report.overflowHours, 0);

  // 2. Preserves ALL completed and locked sessions on regenerate!
  const preservedRes = generateSmartSchedule({
    tasks: [{ id: "t1", title: "Thesis", status: "todo", priority: 4, dueDate: "2026-12-30", estimatedHours: 6 }],
    sessions: [
      { id: "done_1", taskId: "t1", title: "Thesis · Done", date: "2026-12-25", hours: 2, done: true, locked: false },
      { id: "lock_1", taskId: "t1", title: "Thesis · Locked", date: "2026-12-28", hours: 2, done: false, locked: true }
    ],
    dailyCapacity: {},
    weekdayCapacity: { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 },
    config: { strategy: "urgency", horizonDays: 7, maxSessionHours: 2 },
    todayISO: today
  });
  assert.ok(preservedRes.sessions.some((s) => s.id === "done_1" && s.done));
  assert.ok(preservedRes.sessions.some((s) => s.id === "lock_1" && s.locked));
  // Remaining needed = 6 - 2 - 2 = 2h
  assert.equal(preservedRes.report.scheduledHours, 2);

  // 3. Warns explicitly on impossible schedule (overload)
  const overRes = generateSmartSchedule({
    tasks: [{ id: "t_big", title: "Giant Project", status: "todo", priority: 4, dueDate: "2026-12-26", estimatedHours: 6 }],
    sessions: [],
    dailyCapacity: { "2026-12-26": 2 },
    weekdayCapacity: { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 },
    config: { strategy: "urgency", horizonDays: 7, maxSessionHours: 2 },
    todayISO: today
  });
  assert.ok(overRes.report.warnings.some((w) => w.type === "overload"));
  assert.equal(overRes.report.overflowHours, 4);

  // 4. Blocking calendar event reduces available capacity
  const capUnits = getAvailableUnitsForDate({
    dateISO: "2026-12-26",
    dailyCapacity: { "2026-12-26": 4 },
    events: [{ id: "e1", date: "2026-12-26", startTime: "09:00", endTime: "11:00", recurrence: "none", blocksPlanner: true }]
  });
  assert.equal(capUnits, 4); // 4h - 2h = 2h = 4 half-hour units

  // 5. Reschedules missed incomplete sessions without touching completed ones
  const missed = rescheduleMissedSessions({
    sessions: [
      { id: "m1", title: "Old Pending", date: "2026-12-24", hours: 1, done: false, locked: false },
      { id: "m2", title: "Old Done", date: "2026-12-24", hours: 1, done: true, locked: false }
    ],
    todayISO: today,
    weekdayCapacity: { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 }
  });
  assert.equal(missed.movedCount, 1);
  assert.equal(missed.sessions.find((s) => s.id === "m1").date >= today, true);
  assert.equal(missed.sessions.find((s) => s.id === "m2").date, "2026-12-24");

  // 6. Explains scheduling decisions
  assert.ok(zeroRes.report.explanations.length > 0);
}
