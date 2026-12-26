import { describe, expect, it } from "vitest";
import { addDaysISO, gregorianToJalali, isJalaliLeapYear, isoToJalali, jalaliToISO } from "../src/core/date";
import { loadPersistedState, migrateAnyPayload } from "../src/core/migrations";
import { createDefaultState, validateImportPayload } from "../src/core/schema";
import { buildHeatmapData, calculateHabitStreaks, getHabitProgressOnDate, setHabitValueForDate } from "../src/engine/habits";
import { generateSmartSchedule, getAvailableUnitsForDate } from "../src/engine/planner";
import { awardXP, evaluateAchievements, getLevelInfo } from "../src/engine/rpg";
import { localParseHabit } from "../src/services/ai";
import { buildICS } from "../src/services/export";

function memoryStorage(seed: Record<string, string> = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
}

describe("Data migration & validation", () => {
  it("migrates legacy v2 localStorage data without loss and saves backup", () => {
    const legacy = {
      deadlines: [{ id: "dl1", title: "OS Lab", date: "2026-12-30", hours: 6, priority: 3 }],
      studyTasks: [{ id: "st1", deadlineId: "dl1", title: "Part 1", date: "2026-12-26", hours: 2, done: true }],
      dailyCapacity: { "2026-12-27": 0 },
      habits: [{ id: "h1", title: "Deep Work", completedDates: ["2026-12-25", "2026-12-26"] }],
    };
    const store = memoryStorage({ study_habit_planner_v2: JSON.stringify(legacy) });
    const res = loadPersistedState(store);
    expect(res.migrated).toBe(true);
    expect(res.fromVersion).toBe("v2-legacy");
    expect(res.state.tasks).toHaveLength(1);
    expect(res.state.sessions[0].done).toBe(true);
    expect(res.state.dailyCapacity["2026-12-27"]).toBe(0);
    expect(store.getItem("momentum_backup_pre_v4")).toBeTruthy();
  });

  it("rejects malformed import JSON", () => {
    expect(validateImportPayload(null).valid).toBe(false);
    expect(validateImportPayload({ foo: "bar" }).valid).toBe(false);
    expect(validateImportPayload(createDefaultState()).valid).toBe(true);
    expect(migrateAnyPayload(null).migrated).toBe(false);
  });
});

describe("Jalali & ISO date utilities", () => {
  it("converts Gregorian <-> Jalali accurately including leap years", () => {
    expect(gregorianToJalali(2024, 3, 20)).toEqual({ jy: 1403, jm: 1, jd: 1 });
    expect(isJalaliLeapYear(1403)).toBe(true);
    expect(gregorianToJalali(2025, 3, 21)).toEqual({ jy: 1404, jm: 1, jd: 1 });
    for (let i = 0; i < 200; i += 10) {
      const iso = addDaysISO("2025-01-01", i);
      const j = isoToJalali(iso);
      expect(jalaliToISO(j.jy, j.jm, j.jd)).toBe(iso);
    }
  });
});

describe("Smart scheduling engine", () => {
  it("preserves completed/locked sessions and respects 0h days", () => {
    const res = generateSmartSchedule({
      tasks: [{
        id: "t1", title: "Thesis", status: "todo", priority: 4, category: "Study",
        projectId: "", skillId: "", startDate: "", dueDate: "2026-12-30", estimatedHours: 6,
        actualMinutes: 0, isDeadline: true, archived: false, notes: "", subtasks: [],
        recurrence: "none", dependencyIds: [], createdAt: "", completedAt: null,
      }],
      sessions: [
        { id: "done1", taskId: "t1", title: "Done", date: "2026-12-25", startTime: "", endTime: "", hours: 2, actualMinutes: 0, kind: "study", stepIndex: 0, locked: false, done: true, overCapacity: false, reason: "" },
        { id: "lock1", taskId: "t1", title: "Locked", date: "2026-12-28", startTime: "", endTime: "", hours: 2, actualMinutes: 0, kind: "study", stepIndex: 1, locked: true, done: false, overCapacity: false, reason: "" },
      ],
      events: [],
      dailyCapacity: { "2026-12-27": 0 },
      weekdayCapacity: { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 },
      config: { strategy: "balanced", horizonDays: 7, maxSessionHours: 2 },
      todayISO: "2026-12-26",
    });
    expect(res.report.scheduledHours).toBe(2);
    expect(res.sessions.some((s) => s.id === "done1" && s.done)).toBe(true);
    expect(res.sessions.some((s) => s.id === "lock1" && s.locked)).toBe(true);
    expect(res.sessions.some((s) => s.date === "2026-12-27")).toBe(false);
    expect(getAvailableUnitsForDate({ dateISO: "2026-12-27", dailyCapacity: { "2026-12-27": 4 }, weekdayCapacity: {}, events: [{ id: "e1", title: "Lab", date: "2026-12-27", startTime: "09:00", endTime: "11:00", recurrence: "none", color: "", notes: "", blocksPlanner: true }] })).toBe(4);
  });
});

describe("Habits engine", () => {
  it("computes consecutive streaks and quantity progress", () => {
    const h = {
      id: "h1", title: "Read", category: "Study", type: "quantity" as const, frequency: "daily" as const,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6], weeklyTarget: 7, targetValue: 20, unit: "pages",
      color: "#C8F169", paused: false, notes: "", skillId: "",
      completedDates: ["2026-12-10", "2026-12-24", "2026-12-25", "2026-12-26"],
      logs: {}, createdAt: "2026-12-01",
    };
    expect(calculateHabitStreaks(h, "2026-12-26").current).toBe(3);
    const partial = setHabitValueForDate(h, "2026-12-26", 10);
    expect(getHabitProgressOnDate(partial, "2026-12-26").completed).toBe(false);
    expect(buildHeatmapData([h], 14, "2026-12-26")).toHaveLength(14);
  });
});

describe("RPG idempotent XP & achievements", () => {
  it("blocks duplicate XP farming and enforces daily cap", () => {
    const s = createDefaultState();
    s.settings.xpConfig.dailyXpCap = 100;
    expect(awardXP(s, { key: "k1", amount: 60, reason: "Test", date: "2026-12-26" }).amount).toBe(60);
    expect(awardXP(s, { key: "k1", amount: 60, reason: "Dup", date: "2026-12-26" }).awarded).toBe(false);
    expect(awardXP(s, { key: "k2", amount: 80, reason: "Cap", date: "2026-12-26" }).amount).toBe(40);
    expect(getLevelInfo(s.rpg.xp).level).toBe(1);
    expect(evaluateAchievements(s, 7).some((a) => a.id === "habit_streak_7")).toBe(true);
  });
});

describe("AI local parser & ICS export", () => {
  it("parses natural language habits and exports RFC 5545 ICS", () => {
    const parsed = localParseHabit("Read 30 pages every day");
    expect(parsed.type).toBe("quantity");
    expect(parsed.targetValue).toBe(30);
    const ics = buildICS({
      tasks: [{ id: "t1", title: "Exam, 1", status: "todo", priority: 3, category: "Study", projectId: "", skillId: "", startDate: "", dueDate: "2026-12-30", estimatedHours: 2, actualMinutes: 0, isDeadline: true, archived: false, notes: "", subtasks: [], recurrence: "none", dependencyIds: [], createdAt: "", completedAt: null }],
      sessions: [],
      events: [],
    });
    expect(ics).toContain("DTEND;VALUE=DATE:20261231");
    expect(ics).toContain("Exam\\, 1");
  });
});
