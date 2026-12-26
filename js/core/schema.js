import {
  SCHEMA_VERSION,
  DEFAULT_WEEKDAY_CAPACITY,
  DEFAULT_XP_CONFIG,
  DEFAULT_DASHBOARD_WIDGETS
} from "./constants.js";
import { toISODate, isValidISODate } from "../utils/date.js";

export function createDefaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      migratedFrom: null
    },
    tasks: [],
    projects: [],
    habits: [],
    sessions: [],         // Planned/locked/completed study & work blocks
    events: [],           // Fixed calendar events (one-off or recurring)
    dailyCapacity: {},    // { "YYYY-MM-DD": number } overrides
    weekdayCapacity: { ...DEFAULT_WEEKDAY_CAPACITY },
    focusHistory: [],     // [{ id, taskId, mode, plannedMin, actualMin, distractions, note, startedAt, completedAt, date }]
    skills: [],           // [{ id, name, category, level, targetLevel, xp, prerequisites, resources, notes, color }]
    goals: [],            // [{ id, title, horizon, status, dueDate, progress, milestones, projectIds, skillIds, dependencyIds, notes }]
    journal: [],          // [{ id, type: "daily"|"weekly"|"monthly"|"note", date, title, content, achievements, reflection, mood, tags, taskId, projectId, updatedAt }]
    rpg: {
      xp: 0,
      ledger: [],         // Idempotent XP awards: [{ id, key, amount, reason, date, skillId, createdAt }]
      awardedKeys: {},    // { [dedupKey]: true } anti-abuse guard
      achievements: [],   // [{ id, unlockedAt }]
      bosses: [],         // [{ id, title, description, maxHp, currentHp, rewardXp, linkedGoalId, linkedTaskIds, status, dueDate }]
      quests: []          // [{ id, title, type: "daily"|"weekly"|"monthly", target, progress, unit, rewardXp, periodKey, claimed }]
    },
    planner: {
      strategy: "balanced",    // "balanced" | "urgency" | "priority"
      horizonDays: 14,
      maxSessionHours: 2,
      minSessionHours: 0.5,
      breakMinutes: 15,
      workStartTime: "09:00",
      workEndTime: "21:00",
      lastGeneratedAt: null,
      lastReport: null         // { explanations, warnings, scheduledHours, unscheduledHours, plannedAt }
    },
    settings: {
      appName: "Momentum",
      theme: "dark",           // "dark" | "midnight" | "forest" | "light"
      accent: "lime",
      radius: "balanced",      // "sharp" | "balanced" | "soft"
      sidebarCollapsed: false,
      customAccent: "",
      language: "en",          // "en" | "fa"
      calendar: "gregorian",   // "gregorian" | "jalali"
      clockFormat: "24h",      // "24h" | "12h"
      weekStartsOn: 1,         // 1 = Mon, 6 = Sat
      soundEnabled: true,
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      autoStartBreaks: false,
      notifications: {
        enabled: false,
        deadlines: true,
        habits: true,
        focus: true,
        tasks: true,
        dailySummary: true
      },
      xpConfig: { ...DEFAULT_XP_CONFIG },
      dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS.map((w) => ({ ...w }))
    },
    syncConfig: {
      firebaseUrl: "",
      syncKey: "",
      autoSync: false,
      lastSyncedAt: null,
      lastCloudHash: ""
    }
  };
}

export function normalizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== "object") return base;

  const merged = {
    ...base,
    ...raw,
    schemaVersion: SCHEMA_VERSION,
    meta: { ...base.meta, ...(raw.meta || {}) },
    tasks: Array.isArray(raw.tasks) ? raw.tasks.filter(Boolean).map(normalizeTask) : [],
    projects: Array.isArray(raw.projects) ? raw.projects.filter(Boolean).map(normalizeProject) : [],
    habits: Array.isArray(raw.habits) ? raw.habits.filter(Boolean).map(normalizeHabit) : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions.filter(Boolean).map(normalizeSession) : [],
    events: Array.isArray(raw.events) ? raw.events.filter(Boolean).map(normalizeEvent) : [],
    dailyCapacity: normalizeCapacityMap(raw.dailyCapacity),
    weekdayCapacity: { ...DEFAULT_WEEKDAY_CAPACITY, ...(raw.weekdayCapacity || {}) },
    focusHistory: Array.isArray(raw.focusHistory) ? raw.focusHistory.filter(Boolean) : [],
    skills: Array.isArray(raw.skills) ? raw.skills.filter(Boolean).map(normalizeSkill) : [],
    goals: Array.isArray(raw.goals) ? raw.goals.filter(Boolean).map(normalizeGoal) : [],
    journal: Array.isArray(raw.journal) ? raw.journal.filter(Boolean) : [],
    rpg: {
      ...base.rpg,
      ...(raw.rpg || {}),
      ledger: Array.isArray(raw.rpg?.ledger) ? raw.rpg.ledger : [],
      awardedKeys: raw.rpg?.awardedKeys && typeof raw.rpg.awardedKeys === "object" ? raw.rpg.awardedKeys : {},
      achievements: Array.isArray(raw.rpg?.achievements) ? raw.rpg.achievements : [],
      bosses: Array.isArray(raw.rpg?.bosses) ? raw.rpg.bosses : [],
      quests: Array.isArray(raw.rpg?.quests) ? raw.rpg.quests : []
    },
    planner: { ...base.planner, ...(raw.planner || {}) },
    settings: {
      ...base.settings,
      ...(raw.settings || {}),
      notifications: { ...base.settings.notifications, ...(raw.settings?.notifications || {}) },
      xpConfig: { ...DEFAULT_XP_CONFIG, ...(raw.settings?.xpConfig || {}) },
      dashboardWidgets: Array.isArray(raw.settings?.dashboardWidgets) && raw.settings.dashboardWidgets.length
        ? raw.settings.dashboardWidgets
        : base.settings.dashboardWidgets
    },
    syncConfig: { ...base.syncConfig, ...(raw.syncConfig || {}) }
  };

  return merged;
}

function normalizeCapacityMap(map) {
  const out = {};
  if (!map || typeof map !== "object") return out;
  for (const [k, v] of Object.entries(map)) {
    const num = Number(v);
    if (isValidISODate(k) && Number.isFinite(num) && num >= 0 && num <= 24) {
      out[k] = num;
    }
  }
  return out;
}

function normalizeTask(t) {
  const est = Number(t.estimatedHours ?? t.hours ?? 1);
  return {
    id: String(t.id || `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    title: String(t.title || "Untitled Task").trim(),
    status: ["backlog", "todo", "in_progress", "done"].includes(t.status)
      ? t.status
      : (t.done || t.completed ? "done" : "todo"),
    priority: Math.max(1, Math.min(4, Number(t.priority) || 2)),
    category: String(t.category || "Study"),
    projectId: t.projectId || "",
    skillId: t.skillId || "",
    startDate: isValidISODate(t.startDate) ? t.startDate : "",
    dueDate: isValidISODate(t.dueDate) ? t.dueDate : (isValidISODate(t.date) ? t.date : ""),
    estimatedHours: Number.isFinite(est) && est > 0 ? est : 1,
    actualMinutes: Math.max(0, Number(t.actualMinutes) || 0),
    isDeadline: Boolean(t.isDeadline),
    archived: Boolean(t.archived),
    notes: String(t.notes || ""),
    subtasks: Array.isArray(t.subtasks) ? t.subtasks.map((s) => ({
      id: String(s.id || `sub_${Math.random().toString(36).slice(2, 7)}`),
      title: String(s.title || ""),
      done: Boolean(s.done)
    })) : [],
    recurrence: t.recurrence && ["none", "daily", "weekly", "monthly"].includes(t.recurrence) ? t.recurrence : "none",
    dependencyIds: Array.isArray(t.dependencyIds) ? t.dependencyIds.filter(Boolean) : [],
    createdAt: t.createdAt || new Date().toISOString(),
    completedAt: t.completedAt || null
  };
}

function normalizeProject(p) {
  return {
    id: String(p.id || `p_${Date.now()}`),
    title: String(p.title || "Untitled Project").trim(),
    description: String(p.description || ""),
    status: ["active", "on_hold", "completed", "archived"].includes(p.status) ? p.status : "active",
    color: String(p.color || "#6366f1"),
    dueDate: isValidISODate(p.dueDate) ? p.dueDate : "",
    milestones: Array.isArray(p.milestones) ? p.milestones.map((m) => ({
      id: String(m.id || `ms_${Math.random().toString(36).slice(2, 7)}`),
      title: String(m.title || ""),
      dueDate: isValidISODate(m.dueDate) ? m.dueDate : "",
      done: Boolean(m.done)
    })) : [],
    notes: String(p.notes || ""),
    skillId: p.skillId || "",
    createdAt: p.createdAt || new Date().toISOString()
  };
}

function normalizeHabit(h) {
  const completedDates = Array.isArray(h.completedDates)
    ? [...new Set(h.completedDates.filter(isValidISODate))].sort()
    : [];
  const logs = h.logs && typeof h.logs === "object" ? { ...h.logs } : {};
  // Ensure legacy completedDates reflect inside logs too
  for (const d of completedDates) {
    if (logs[d] === undefined) logs[d] = Number(h.targetValue) || 1;
  }
  return {
    id: String(h.id || `h_${Date.now()}`),
    title: String(h.title || "Untitled Habit").trim(),
    category: String(h.category || "General"),
    type: ["binary", "quantity", "time"].includes(h.type) ? h.type : "binary",
    frequency: ["daily", "weekly", "monthly", "custom"].includes(h.frequency) ? h.frequency : "daily",
    daysOfWeek: Array.isArray(h.daysOfWeek) ? h.daysOfWeek.map(Number).filter((d) => d >= 0 && d <= 6) : [0, 1, 2, 3, 4, 5, 6],
    weeklyTarget: Math.max(1, Number(h.weeklyTarget) || 5),
    targetValue: Math.max(1, Number(h.targetValue) || 1),
    unit: String(h.unit || (h.type === "time" ? "min" : "")),
    color: String(h.color || "#10b981"),
    paused: Boolean(h.paused),
    notes: String(h.notes || ""),
    skillId: h.skillId || "",
    completedDates,
    logs,
    createdAt: h.createdAt || toISODate()
  };
}

function normalizeSession(s) {
  const hrs = Number(s.hours);
  return {
    id: String(s.id || `ses_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    taskId: s.taskId || s.deadlineId || "",
    title: String(s.title || "Study Session"),
    date: isValidISODate(s.date) ? s.date : toISODate(),
    startTime: typeof s.startTime === "string" ? s.startTime : "",
    endTime: typeof s.endTime === "string" ? s.endTime : "",
    hours: Number.isFinite(hrs) && hrs > 0 ? hrs : 1,
    actualMinutes: Math.max(0, Number(s.actualMinutes) || 0),
    kind: s.kind === "work" ? "work" : "study",
    stepIndex: Number.isFinite(Number(s.stepIndex)) ? Number(s.stepIndex) : 0,
    locked: Boolean(s.locked),
    done: Boolean(s.done),
    overCapacity: Boolean(s.overCapacity),
    reason: String(s.reason || "")
  };
}

function normalizeEvent(e) {
  return {
    id: String(e.id || `ev_${Date.now()}`),
    title: String(e.title || "Event"),
    date: isValidISODate(e.date) ? e.date : toISODate(),
    startTime: typeof e.startTime === "string" ? e.startTime : "09:00",
    endTime: typeof e.endTime === "string" ? e.endTime : "10:00",
    recurrence: ["none", "daily", "weekly", "monthly"].includes(e.recurrence) ? e.recurrence : "none",
    color: String(e.color || "#6366f1"),
    notes: String(e.notes || ""),
    blocksPlanner: e.blocksPlanner !== false
  };
}

function normalizeSkill(sk) {
  return {
    id: String(sk.id || `sk_${Date.now()}`),
    name: String(sk.name || "Untitled Skill"),
    category: String(sk.category || "General"),
    targetLevel: Math.max(2, Number(sk.targetLevel) || 10),
    xp: Math.max(0, Number(sk.xp) || 0),
    studyMinutes: Math.max(0, Number(sk.studyMinutes) || 0),
    color: String(sk.color || "#8b5cf6"),
    prerequisites: Array.isArray(sk.prerequisites) ? sk.prerequisites.filter(Boolean) : [],
    roadmap: Array.isArray(sk.roadmap) ? sk.roadmap : [],
    resources: Array.isArray(sk.resources) ? sk.resources : [],
    notes: String(sk.notes || "")
  };
}

function normalizeGoal(g) {
  return {
    id: String(g.id || `gl_${Date.now()}`),
    title: String(g.title || "Untitled Goal"),
    horizon: ["monthly", "quarterly", "yearly"].includes(g.horizon) ? g.horizon : "quarterly",
    status: ["active", "completed", "paused", "archived"].includes(g.status) ? g.status : "active",
    dueDate: isValidISODate(g.dueDate) ? g.dueDate : "",
    progress: Math.max(0, Math.min(100, Number(g.progress) || 0)),
    milestones: Array.isArray(g.milestones) ? g.milestones : [],
    projectIds: Array.isArray(g.projectIds) ? g.projectIds : [],
    skillIds: Array.isArray(g.skillIds) ? g.skillIds : [],
    dependencyIds: Array.isArray(g.dependencyIds) ? g.dependencyIds : [],
    notes: String(g.notes || ""),
    completedAt: g.completedAt || null
  };
}

export function validateImportedData(data) {
  const issues = [];
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { valid: false, issues: ["Root JSON must be an object."], format: "unknown" };
  }

  const isV3 = data.schemaVersion >= 3 || Array.isArray(data.tasks) || Array.isArray(data.sessions);
  const isV2 = Array.isArray(data.deadlines) || Array.isArray(data.studyTasks);

  if (!isV3 && !isV2 && !Array.isArray(data.habits)) {
    issues.push("Unrecognized backup structure (expected tasks, deadlines, or habits arrays).");
  }

  if (data.tasks && !Array.isArray(data.tasks)) issues.push("`tasks` must be an array.");
  if (data.habits && !Array.isArray(data.habits)) issues.push("`habits` must be an array.");
  if (data.deadlines && !Array.isArray(data.deadlines)) issues.push("`deadlines` must be an array.");
  if (data.dailyCapacity && typeof data.dailyCapacity !== "object") issues.push("`dailyCapacity` must be an object.");

  return {
    valid: issues.length === 0,
    issues,
    format: isV3 ? "v3" : (isV2 ? "v2-legacy" : "partial"),
    summary: {
      tasks: (data.tasks?.length || 0) + (data.deadlines?.length || 0),
      sessions: (data.sessions?.length || 0) + (data.studyTasks?.length || 0),
      habits: data.habits?.length || 0,
      projects: data.projects?.length || 0,
      goals: data.goals?.length || 0,
      skills: data.skills?.length || 0,
      journal: data.journal?.length || 0
    }
  };
}

export function runIntegrityCheck(state) {
  const warnings = [];
  const taskIds = new Set(state.tasks.map((t) => t.id));
  const projectIds = new Set(state.projects.map((p) => p.id));
  const skillIds = new Set(state.skills.map((s) => s.id));

  const orphanSessions = state.sessions.filter((s) => s.taskId && !taskIds.has(s.taskId));
  if (orphanSessions.length) {
    warnings.push(`${orphanSessions.length} scheduled session(s) reference a removed task.`);
  }

  const badProjects = state.tasks.filter((t) => t.projectId && !projectIds.has(t.projectId));
  if (badProjects.length) {
    warnings.push(`${badProjects.length} task(s) reference a missing project.`);
  }

  const badSkills = state.tasks.filter((t) => t.skillId && !skillIds.has(t.skillId));
  if (badSkills.length) {
    warnings.push(`${badSkills.length} task(s) reference a missing skill.`);
  }

  // Check duplicate IDs
  const seenIds = new Set();
  let dupCount = 0;
  for (const list of [state.tasks, state.projects, state.habits, state.sessions, state.goals, state.skills]) {
    for (const item of list) {
      if (seenIds.has(item.id)) dupCount++;
      seenIds.add(item.id);
    }
  }
  if (dupCount) warnings.push(`${dupCount} duplicate entity ID(s) detected.`);

  return {
    ok: warnings.length === 0,
    warnings,
    stats: {
      tasks: state.tasks.length,
      sessions: state.sessions.length,
      habits: state.habits.length,
      projects: state.projects.length,
      goals: state.goals.length,
      skills: state.skills.length,
      journal: state.journal.length,
      xpLedger: state.rpg.ledger.length
    }
  };
}
