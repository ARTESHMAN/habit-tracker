import { SCHEMA_VERSION } from "./constants.js";
import { createDefaultState, normalizeState } from "./schema.js";
import { isValidISODate } from "../utils/date.js";

/**
 * Migrate legacy study_habit_planner_v2 payloads cleanly into schema v3
 * without losing deadlines, studyTasks, completion history, capacities, habits, or sync settings.
 */
export function migrateLegacyV2ToV3(legacy) {
  const base = createDefaultState();
  if (!legacy || typeof legacy !== "object") return base;

  const taskIds = new Set();
  const tasks = [];

  if (Array.isArray(legacy.deadlines)) {
    for (const dl of legacy.deadlines) {
      if (!dl || !dl.title) continue;
      const id = String(dl.id || `dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
      taskIds.add(id);
      const oldPriority = Number(dl.priority) || 2;
      // Legacy priority: 3=High, 2=Medium, 1=Low -> v3 priority: 4=Urgent, 3=High, 2=Medium, 1=Low
      const mappedPriority = oldPriority >= 3 ? 3 : (oldPriority === 2 ? 2 : 1);
      tasks.push({
        id,
        title: String(dl.title).trim(),
        status: "todo",
        priority: mappedPriority,
        category: "Study",
        dueDate: isValidISODate(dl.date) ? dl.date : "",
        estimatedHours: Math.max(0.5, Number(dl.hours) || 1),
        isDeadline: true,
        notes: "",
        subtasks: [],
        recurrence: "none",
        dependencyIds: []
      });
    }
  }

  const sessions = [];
  if (Array.isArray(legacy.studyTasks)) {
    for (const st of legacy.studyTasks) {
      if (!st) continue;
      sessions.push({
        id: String(st.id || `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
        taskId: st.deadlineId && taskIds.has(String(st.deadlineId)) ? String(st.deadlineId) : "",
        title: String(st.title || "Study Session"),
        date: isValidISODate(st.date) ? st.date : "",
        hours: Math.max(0.5, Number(st.hours) || 1),
        stepIndex: Number(st.stepIndex) || 0,
        done: Boolean(st.done),
        overCapacity: Boolean(st.overCapacity),
        locked: false,
        kind: "study"
      });
    }
  }

  const habits = Array.isArray(legacy.habits)
    ? legacy.habits.filter(Boolean).map((h) => ({
      id: String(h.id || `h_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`),
      title: String(h.title || "Habit").trim(),
      category: "Study",
      type: "binary",
      frequency: "daily",
      targetValue: 1,
      completedDates: Array.isArray(h.completedDates) ? h.completedDates.filter(isValidISODate) : []
    }))
    : [];

  return normalizeState({
    ...base,
    meta: {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      migratedFrom: "study_habit_planner_v2"
    },
    tasks,
    sessions,
    habits,
    dailyCapacity: legacy.dailyCapacity && typeof legacy.dailyCapacity === "object" ? legacy.dailyCapacity : {},
    syncConfig: {
      ...base.syncConfig,
      firebaseUrl: String(legacy.syncConfig?.firebaseUrl || ""),
      syncKey: String(legacy.syncConfig?.syncKey || "")
    }
  });
}

/**
 * Main entry point for migrating any persisted payload to SCHEMA_VERSION.
 */
export function migrateState(raw) {
  if (!raw || typeof raw !== "object") {
    return { state: createDefaultState(), migrated: false, fromVersion: null };
  }

  const hasLegacyShape = !raw.schemaVersion && (Array.isArray(raw.deadlines) || Array.isArray(raw.studyTasks));
  if (hasLegacyShape) {
    return {
      state: migrateLegacyV2ToV3(raw),
      migrated: true,
      fromVersion: "v2-legacy"
    };
  }

  const currentVersion = Number(raw.schemaVersion) || 0;
  if (currentVersion < SCHEMA_VERSION) {
    // Future incremental migrations hook in here
    return {
      state: normalizeState({
        ...raw,
        meta: {
          ...(raw.meta || {}),
          migratedFrom: raw.meta?.migratedFrom || `v${currentVersion}`,
          updatedAt: new Date().toISOString()
        }
      }),
      migrated: true,
      fromVersion: `v${currentVersion}`
    };
  }

  return {
    state: normalizeState(raw),
    migrated: false,
    fromVersion: `v${currentVersion}`
  };
}
