import { DEFAULT_WEEKDAY_CAPACITY, DEFAULT_XP_CONFIG, SCHEMA_VERSION } from "./constants";
import { isValidISODate, toISODate } from "./date";
import type { Habit, MomentumState, StudySession, Task } from "@/types/momentum";

export function createDefaultState(): MomentumState {
  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: { createdAt: now, updatedAt: now, migratedFrom: null },
    tasks: [],
    projects: [],
    habits: [],
    sessions: [],
    events: [],
    dailyCapacity: {},
    weekdayCapacity: { ...DEFAULT_WEEKDAY_CAPACITY },
    focusHistory: [],
    skills: [],
    goals: [],
    journal: [],
    rpg: { xp: 0, ledger: [], awardedKeys: {}, achievements: [], bosses: [], quests: [] },
    planner: {
      strategy: "balanced",
      horizonDays: 14,
      maxSessionHours: 2,
      minSessionHours: 0.5,
      breakMinutes: 15,
      workStartTime: "09:00",
      workEndTime: "21:00",
      lastGeneratedAt: null,
      lastReport: null,
    },
    settings: {
      appName: "Momentum",
      theme: "dark",
      accent: "lime",
      radius: "sharp",
      sidebarCollapsed: false,
      language: "en",
      calendar: "gregorian",
      clockFormat: "24h",
      weekStartsOn: 1,
      soundEnabled: true,
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      aiBackendUrl: "",
      notifications: { enabled: false, deadlines: true, habits: true, focus: true, tasks: true, dailySummary: true },
      xpConfig: { ...DEFAULT_XP_CONFIG },
    },
    syncConfig: { firebaseUrl: "", syncKey: "", lastSyncedAt: null },
  };
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function normalizeTask(raw: any): Task {
  const est = Number(raw?.estimatedHours ?? raw?.hours ?? 1);
  const p = Math.max(1, Math.min(4, Number(raw?.priority) || 2)) as 1 | 2 | 3 | 4;
  return {
    id: String(raw?.id || `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    title: String(raw?.title || "Untitled Task").trim(),
    status: ["backlog", "todo", "in_progress", "done"].includes(raw?.status)
      ? raw.status
      : raw?.done || raw?.completed
        ? "done"
        : "todo",
    priority: p,
    category: String(raw?.category || "Study"),
    projectId: String(raw?.projectId || ""),
    skillId: String(raw?.skillId || ""),
    startDate: isValidISODate(raw?.startDate) ? raw.startDate : "",
    dueDate: isValidISODate(raw?.dueDate) ? raw.dueDate : isValidISODate(raw?.date) ? raw.date : "",
    estimatedHours: Number.isFinite(est) && est > 0 ? est : 1,
    actualMinutes: Math.max(0, Number(raw?.actualMinutes) || 0),
    isDeadline: Boolean(raw?.isDeadline),
    archived: Boolean(raw?.archived),
    notes: String(raw?.notes || ""),
    subtasks: Array.isArray(raw?.subtasks)
      ? raw.subtasks.map((s: any) => ({
          id: String(s?.id || `sub_${Math.random().toString(36).slice(2, 7)}`),
          title: String(s?.title || ""),
          done: Boolean(s?.done),
        }))
      : [],
    recurrence: ["none", "daily", "weekly", "monthly"].includes(raw?.recurrence) ? raw.recurrence : "none",
    dependencyIds: Array.isArray(raw?.dependencyIds) ? raw.dependencyIds.filter(Boolean) : [],
    createdAt: raw?.createdAt || new Date().toISOString(),
    completedAt: raw?.completedAt || null,
  };
}

function normalizeHabit(raw: any): Habit {
  const completedDates = Array.isArray(raw?.completedDates)
    ? [...new Set((raw.completedDates as string[]).filter(isValidISODate))].sort()
    : [];
  const logs: Record<string, number> =
    raw?.logs && typeof raw.logs === "object" ? { ...raw.logs } : {};
  const targetValue = Math.max(1, Number(raw?.targetValue) || 1);
  for (const d of completedDates) {
    if (logs[d] === undefined) logs[d] = targetValue;
  }
  return {
    id: String(raw?.id || `h_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`),
    title: String(raw?.title || "Habit").trim(),
    category: String(raw?.category || "General"),
    type: ["binary", "quantity", "time"].includes(raw?.type) ? raw.type : "binary",
    frequency: ["daily", "weekly", "monthly", "custom"].includes(raw?.frequency) ? raw.frequency : "daily",
    daysOfWeek: Array.isArray(raw?.daysOfWeek) ? raw.daysOfWeek.map(Number).filter((d: number) => d >= 0 && d <= 6) : [0, 1, 2, 3, 4, 5, 6],
    weeklyTarget: Math.max(1, Number(raw?.weeklyTarget) || 5),
    targetValue,
    unit: String(raw?.unit || (raw?.type === "time" ? "min" : "")),
    color: String(raw?.color || "#C8F169"),
    paused: Boolean(raw?.paused),
    notes: String(raw?.notes || ""),
    skillId: String(raw?.skillId || ""),
    completedDates,
    logs,
    createdAt: raw?.createdAt || toISODate(),
  };
}

function normalizeSession(raw: any): StudySession {
  const hrs = Number(raw?.hours);
  return {
    id: String(raw?.id || `ses_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    taskId: String(raw?.taskId || raw?.deadlineId || ""),
    title: String(raw?.title || "Study Session"),
    date: isValidISODate(raw?.date) ? raw.date : toISODate(),
    startTime: typeof raw?.startTime === "string" ? raw.startTime : "",
    endTime: typeof raw?.endTime === "string" ? raw.endTime : "",
    hours: Number.isFinite(hrs) && hrs > 0 ? hrs : 1,
    actualMinutes: Math.max(0, Number(raw?.actualMinutes) || 0),
    kind: raw?.kind === "work" ? "work" : "study",
    stepIndex: Number(raw?.stepIndex) || 0,
    locked: Boolean(raw?.locked),
    done: Boolean(raw?.done),
    overCapacity: Boolean(raw?.overCapacity),
    reason: String(raw?.reason || ""),
  };
}

export function normalizeState(raw: any): MomentumState {
  const base = createDefaultState();
  if (!raw || typeof raw !== "object") return base;

  const dailyCapacity: Record<string, number> = {};
  if (raw.dailyCapacity && typeof raw.dailyCapacity === "object") {
    for (const [k, v] of Object.entries(raw.dailyCapacity)) {
      const n = Number(v);
      if (isValidISODate(k) && Number.isFinite(n) && n >= 0 && n <= 24) dailyCapacity[k] = n;
    }
  }

  return {
    ...base,
    schemaVersion: SCHEMA_VERSION,
    meta: { ...base.meta, ...(raw.meta || {}) },
    tasks: dedupeById(Array.isArray(raw.tasks) ? raw.tasks.filter(Boolean).map(normalizeTask) : []),
    projects: dedupeById(Array.isArray(raw.projects) ? raw.projects.filter(Boolean) : []),
    habits: dedupeById(Array.isArray(raw.habits) ? raw.habits.filter(Boolean).map(normalizeHabit) : []),
    sessions: dedupeById(Array.isArray(raw.sessions) ? raw.sessions.filter(Boolean).map(normalizeSession) : []),
    events: dedupeById(Array.isArray(raw.events) ? raw.events.filter(Boolean) : []),
    dailyCapacity,
    weekdayCapacity: { ...DEFAULT_WEEKDAY_CAPACITY, ...(raw.weekdayCapacity || {}) },
    focusHistory: Array.isArray(raw.focusHistory) ? raw.focusHistory.filter(Boolean) : [],
    skills: dedupeById(Array.isArray(raw.skills) ? raw.skills.filter(Boolean) : []),
    goals: dedupeById(Array.isArray(raw.goals) ? raw.goals.filter(Boolean) : []),
    journal: dedupeById(Array.isArray(raw.journal) ? raw.journal.filter(Boolean) : []),
    rpg: {
      ...base.rpg,
      ...(raw.rpg || {}),
      ledger: Array.isArray(raw.rpg?.ledger) ? raw.rpg.ledger : [],
      awardedKeys: raw.rpg?.awardedKeys && typeof raw.rpg.awardedKeys === "object" ? raw.rpg.awardedKeys : {},
      achievements: Array.isArray(raw.rpg?.achievements) ? raw.rpg.achievements : [],
      bosses: Array.isArray(raw.rpg?.bosses) ? raw.rpg.bosses : [],
      quests: Array.isArray(raw.rpg?.quests) ? raw.rpg.quests : [],
    },
    planner: { ...base.planner, ...(raw.planner || {}) },
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      notifications: { ...base.settings.notifications, ...(raw.settings?.notifications || {}) },
      xpConfig: { ...DEFAULT_XP_CONFIG, ...(raw.settings?.xpConfig || {}) },
    },
    syncConfig: { ...base.syncConfig, ...(raw.syncConfig || {}) },
  };
}

export function validateImportPayload(data: unknown) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { valid: false, format: "unknown", issues: ["Root JSON must be an object."], summary: null };
  }
  const obj = data as Record<string, any>;
  const isV4 = Number(obj.schemaVersion) >= 4;
  const isV3 = Number(obj.schemaVersion) === 3 || Array.isArray(obj.tasks) || Array.isArray(obj.sessions);
  const isV2 = Array.isArray(obj.deadlines) || Array.isArray(obj.studyTasks);
  if (!isV4 && !isV3 && !isV2 && !Array.isArray(obj.habits)) {
    return { valid: false, format: "unknown", issues: ["Unrecognized Momentum backup structure."], summary: null };
  }
  return {
    valid: true,
    format: isV4 ? "v4" : isV3 ? "v3" : isV2 ? "v2-legacy" : "partial",
    issues: [],
    summary: {
      tasks: (obj.tasks?.length || 0) + (obj.deadlines?.length || 0),
      sessions: (obj.sessions?.length || 0) + (obj.studyTasks?.length || 0),
      habits: obj.habits?.length || 0,
      projects: obj.projects?.length || 0,
      goals: obj.goals?.length || 0,
      skills: obj.skills?.length || 0,
      journal: obj.journal?.length || 0,
    },
  };
}
