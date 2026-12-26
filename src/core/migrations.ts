import { LEGACY_KEY_V2, LEGACY_KEY_V3, PRE_MIGRATION_BACKUP_KEY, STORAGE_KEY } from "./constants";
import { createDefaultState, normalizeState } from "./schema";
import { isValidISODate } from "./date";
import type { MomentumState } from "@/types/momentum";

export interface MigrationResult {
  state: MomentumState;
  migrated: boolean;
  fromVersion: string | null;
}

export function migrateLegacyV2(legacy: any): MomentumState {
  const base = createDefaultState();
  const taskIds = new Set<string>();
  const tasks = Array.isArray(legacy?.deadlines)
    ? legacy.deadlines.filter(Boolean).map((dl: any) => {
        const id = String(dl.id || `dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
        taskIds.add(id);
        return {
          id,
          title: String(dl.title || "Untitled Deadline").trim(),
          status: "todo",
          priority: Number(dl.priority) >= 3 ? 3 : Number(dl.priority) === 2 ? 2 : 1,
          category: "Study",
          dueDate: isValidISODate(dl.date) ? dl.date : "",
          estimatedHours: Math.max(0.5, Number(dl.hours) || 1),
          isDeadline: true,
        };
      })
    : [];

  const sessions = Array.isArray(legacy?.studyTasks)
    ? legacy.studyTasks.filter(Boolean).map((st: any) => ({
        id: String(st.id || `st_${Math.random().toString(36).slice(2, 7)}`),
        taskId: st.deadlineId && taskIds.has(String(st.deadlineId)) ? String(st.deadlineId) : "",
        title: String(st.title || "Study Session"),
        date: isValidISODate(st.date) ? st.date : "",
        hours: Math.max(0.5, Number(st.hours) || 1),
        stepIndex: Number(st.stepIndex) || 0,
        done: Boolean(st.done),
        overCapacity: Boolean(st.overCapacity),
      }))
    : [];

  const habits = Array.isArray(legacy?.habits)
    ? legacy.habits.filter(Boolean).map((h: any) => ({
        id: String(h.id || `h_${Math.random().toString(36).slice(2, 6)}`),
        title: String(h.title || "Habit").trim(),
        category: "Study",
        completedDates: Array.isArray(h.completedDates) ? h.completedDates.filter(isValidISODate) : [],
      }))
    : [];

  return normalizeState({
    ...base,
    meta: { ...base.meta, migratedFrom: "study_habit_planner_v2" },
    tasks,
    sessions,
    habits,
    dailyCapacity: legacy?.dailyCapacity && typeof legacy.dailyCapacity === "object" ? legacy.dailyCapacity : {},
    syncConfig: {
      firebaseUrl: String(legacy?.syncConfig?.firebaseUrl || ""),
      syncKey: String(legacy?.syncConfig?.syncKey || ""),
      lastSyncedAt: null,
    },
  });
}

export function migrateAnyPayload(raw: any): MigrationResult {
  if (!raw || typeof raw !== "object") {
    return { state: createDefaultState(), migrated: false, fromVersion: null };
  }
  const hasLegacyV2 = !raw.schemaVersion && (Array.isArray(raw.deadlines) || Array.isArray(raw.studyTasks));
  if (hasLegacyV2) {
    return { state: migrateLegacyV2(raw), migrated: true, fromVersion: "v2-legacy" };
  }
  const ver = Number(raw.schemaVersion) || 0;
  if (ver < 4) {
    return {
      state: normalizeState({ ...raw, meta: { ...(raw.meta || {}), migratedFrom: `v${ver || 3}` } }),
      migrated: true,
      fromVersion: `v${ver || 3}`,
    };
  }
  return { state: normalizeState(raw), migrated: false, fromVersion: `v${ver}` };
}

export function loadPersistedState(storage: Pick<Storage, "getItem" | "setItem">): MigrationResult {
  const safeRead = (key: string) => {
    try {
      const raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const safeWrite = (key: string, value: unknown) => {
    try {
      storage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota failures during backup snapshot
    }
  };

  const v4 = safeRead(STORAGE_KEY);
  if (v4) return migrateAnyPayload(v4);

  const v3 = safeRead(LEGACY_KEY_V3);
  if (v3) {
    safeWrite(PRE_MIGRATION_BACKUP_KEY, v3);
    const res = migrateAnyPayload(v3);
    safeWrite(STORAGE_KEY, res.state);
    return res;
  }

  const v2 = safeRead(LEGACY_KEY_V2);
  if (v2) {
    safeWrite(PRE_MIGRATION_BACKUP_KEY, v2);
    const res = migrateAnyPayload(v2);
    safeWrite(STORAGE_KEY, res.state);
    return res;
  }

  return { state: createDefaultState(), migrated: false, fromVersion: null };
}
