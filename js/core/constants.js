export const SCHEMA_VERSION = 3;
export const STORAGE_KEY = "momentum_os_v3";
export const LEGACY_STORAGE_KEY_V2 = "study_habit_planner_v2";
export const PRE_MIGRATION_BACKUP_KEY = "momentum_backup_pre_v3";
export const AUTO_BACKUP_KEY = "momentum_os_autobackup";

export const APP_NAME = "Momentum";

export const DEFAULT_WEEKDAY_CAPACITY = {
  0: 2, // Sun
  1: 2.5, // Mon
  2: 2.5, // Tue
  3: 2.5, // Wed
  4: 2.5, // Thu
  5: 2, // Fri
  6: 2 // Sat
};

export const DEFAULT_XP_CONFIG = {
  taskCompleteBase: 25,
  taskPriorityMultiplier: { 1: 0.8, 2: 1, 3: 1.4, 4: 1.8 },
  subtaskComplete: 8,
  sessionCompletePerHalfHour: 12,
  habitComplete: 15,
  habitStreakBonusPerDay: 2,
  habitStreakBonusCap: 20,
  focusPer10Min: 6,
  journalEntry: 15,
  milestoneComplete: 40,
  goalComplete: 120,
  bossDefeat: 200,
  questComplete: 50,
  dailyXpCap: 1200
};

export const ACCENT_PRESETS = [
  { id: "lime", label: "Electric Lime", hex: "#B7F36B", hover: "#C6F785", ink: "#0B0D12", soft: "rgba(183, 243, 107, 0.11)" },
  { id: "cyan", label: "Soft Cyan", hex: "#63D8E8", hover: "#7DE1EE", ink: "#0B0D12", soft: "rgba(99, 216, 232, 0.12)" },
  { id: "emerald", label: "Emerald", hex: "#34D399", hover: "#4AE0A9", ink: "#0B0D12", soft: "rgba(52, 211, 153, 0.12)" },
  { id: "amber", label: "Warm Amber", hex: "#F2B866", hover: "#F5C682", ink: "#0B0D12", soft: "rgba(242, 184, 102, 0.12)" },
  { id: "indigo", label: "Indigo", hex: "#818CF8", hover: "#9AA3FA", ink: "#0B0D12", soft: "rgba(129, 140, 248, 0.14)" },
  { id: "rose", label: "Rose", hex: "#FB7185", hover: "#FC8A9B", ink: "#0B0D12", soft: "rgba(251, 113, 133, 0.13)" }
];

export const TASK_STATUSES = [
  { id: "backlog", labelKey: "status.backlog" },
  { id: "todo", labelKey: "status.todo" },
  { id: "in_progress", labelKey: "status.in_progress" },
  { id: "done", labelKey: "status.done" }
];

export const PRIORITY_META = {
  1: { id: 1, label: "Low", short: "P4", color: "#10b981" },
  2: { id: 2, label: "Medium", short: "P3", color: "#3b82f6" },
  3: { id: 3, label: "High", short: "P2", color: "#f59e0b" },
  4: { id: 4, label: "Urgent", short: "P1", color: "#ef4444" }
};

export const DEFAULT_DASHBOARD_WIDGETS = [
  { id: "kpis", visible: true, order: 0 },
  { id: "today_plan", visible: true, order: 1 },
  { id: "upcoming_deadlines", visible: true, order: 2 },
  { id: "active_tasks", visible: true, order: 3 },
  { id: "habits_today", visible: true, order: 4 },
  { id: "rpg_card", visible: true, order: 5 },
  { id: "weekly_progress", visible: true, order: 6 },
  { id: "focus_quick", visible: true, order: 7 }
];

export const NAV_ITEMS = [
  { id: "dashboard", labelKey: "nav.dashboard", icon: "layout", group: "core" },
  { id: "tasks", labelKey: "nav.tasks", icon: "check-square", group: "core" },
  { id: "habits", labelKey: "nav.habits", icon: "repeat", group: "core" },
  { id: "planner", labelKey: "nav.planner", icon: "sparkles", group: "plan" },
  { id: "calendar", labelKey: "nav.calendar", icon: "calendar", group: "plan" },
  { id: "focus", labelKey: "nav.focus", icon: "timer", group: "plan" },
  { id: "projects", labelKey: "nav.projects", icon: "folder", group: "grow" },
  { id: "goals", labelKey: "nav.goals", icon: "target", group: "grow" },
  { id: "skills", labelKey: "nav.skills", icon: "book", group: "grow" },
  { id: "rpg", labelKey: "nav.rpg", icon: "trophy", group: "grow" },
  { id: "analytics", labelKey: "nav.analytics", icon: "chart", group: "reflect" },
  { id: "journal", labelKey: "nav.journal", icon: "pen", group: "reflect" },
  { id: "settings", labelKey: "nav.settings", icon: "settings", group: "system" }
];
