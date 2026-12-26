import type { AccentId, XpConfig } from "@/types/momentum";

export const SCHEMA_VERSION = 4;
export const STORAGE_KEY = "momentum_os_v4";
export const LEGACY_KEY_V3 = "momentum_os_v3";
export const LEGACY_KEY_V2 = "study_habit_planner_v2";
export const PRE_MIGRATION_BACKUP_KEY = "momentum_backup_pre_v4";

export const DEFAULT_WEEKDAY_CAPACITY: Record<number, number> = {
  0: 2,
  1: 2.5,
  2: 2.5,
  3: 2.5,
  4: 2.5,
  5: 2,
  6: 2,
};

export const DEFAULT_XP_CONFIG: XpConfig = {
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
  dailyXpCap: 1200,
};

export const ACCENT_PRESETS: Array<{
  id: AccentId;
  label: string;
  hex: string;
  hover: string;
  ink: string;
  soft: string;
}> = [
  { id: "lime", label: "Chartreuse", hex: "#C8F169", hover: "#D4F585", ink: "#08090B", soft: "rgba(200,241,105,0.10)" },
  { id: "cyan", label: "Ice Slate", hex: "#7DD3E8", hover: "#94DCEE", ink: "#08090B", soft: "rgba(125,211,232,0.11)" },
  { id: "emerald", label: "Emerald", hex: "#34D399", hover: "#4CE0AB", ink: "#08090B", soft: "rgba(52,211,153,0.11)" },
  { id: "amber", label: "Warm Amber", hex: "#E5B263", hover: "#EBC07E", ink: "#08090B", soft: "rgba(229,178,99,0.12)" },
  { id: "indigo", label: "Indigo", hex: "#818CF8", hover: "#9AA3FA", ink: "#08090B", soft: "rgba(129,140,248,0.14)" },
  { id: "rose", label: "Rose", hex: "#E57373", hover: "#EC8C8C", ink: "#08090B", soft: "rgba(229,115,115,0.12)" },
];

export const PRIORITY_META: Record<1 | 2 | 3 | 4, { label: string; short: string; color: string }> = {
  1: { label: "Low", short: "P4", color: "#6EE7A0" },
  2: { label: "Medium", short: "P3", color: "#7DD3E8" },
  3: { label: "High", short: "P2", color: "#E5B263" },
  4: { label: "Urgent", short: "P1", color: "#E57373" },
};
