export type ThemeId = "dark" | "midnight" | "forest" | "light";
export type RadiusId = "sharp" | "balanced" | "soft";
export type AccentId = "lime" | "cyan" | "emerald" | "amber" | "indigo" | "rose";
export type LanguageId = "en" | "fa";
export type CalendarMode = "gregorian" | "jalali";
export type ClockFormat = "24h" | "12h";
export type TaskStatus = "backlog" | "todo" | "in_progress" | "done";
export type Recurrence = "none" | "daily" | "weekly" | "monthly";
export type PlanStrategy = "balanced" | "urgency" | "priority";
export type HabitType = "binary" | "quantity" | "time";
export type HabitFrequency = "daily" | "weekly" | "monthly" | "custom";
export type JournalType = "daily" | "weekly" | "monthly" | "note";
export type MoodId = "great" | "good" | "neutral" | "low";
export type GoalHorizon = "monthly" | "quarterly" | "yearly";
export type ProjectStatus = "active" | "on_hold" | "completed" | "archived";

export type RouteId =
  | "dashboard"
  | "tasks"
  | "habits"
  | "planner"
  | "calendar"
  | "focus"
  | "projects"
  | "goals"
  | "skills"
  | "rpg"
  | "analytics"
  | "journal"
  | "ai"
  | "settings";

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: 1 | 2 | 3 | 4;
  category: string;
  projectId: string;
  skillId: string;
  startDate: string;
  dueDate: string;
  estimatedHours: number;
  actualMinutes: number;
  isDeadline: boolean;
  archived: boolean;
  notes: string;
  subtasks: Subtask[];
  recurrence: Recurrence;
  dependencyIds: string[];
  createdAt: string;
  completedAt: string | null;
}

export interface Milestone {
  id: string;
  title: string;
  dueDate?: string;
  done: boolean;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  status: ProjectStatus;
  color: string;
  dueDate: string;
  milestones: Milestone[];
  notes: string;
  skillId: string;
  createdAt: string;
}

export interface Habit {
  id: string;
  title: string;
  category: string;
  type: HabitType;
  frequency: HabitFrequency;
  daysOfWeek: number[];
  weeklyTarget: number;
  targetValue: number;
  unit: string;
  color: string;
  paused: boolean;
  notes: string;
  skillId: string;
  completedDates: string[];
  logs: Record<string, number>;
  createdAt: string;
}

export interface StudySession {
  id: string;
  taskId: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  hours: number;
  actualMinutes: number;
  kind: "study" | "work";
  stepIndex: number;
  locked: boolean;
  done: boolean;
  overCapacity: boolean;
  reason: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  recurrence: Recurrence;
  color: string;
  notes: string;
  blocksPlanner: boolean;
}

export interface FocusEntry {
  id: string;
  taskId: string;
  mode: "focus" | "stopwatch";
  plannedMin: number;
  actualMin: number;
  distractions: number;
  note: string;
  date: string;
  completedAt: string;
}

export interface SkillRoadmapItem {
  id: string;
  title: string;
  done: boolean;
}

export interface SkillResource {
  title: string;
  url: string;
}

export interface Skill {
  id: string;
  name: string;
  category: string;
  targetLevel: number;
  xp: number;
  studyMinutes: number;
  color: string;
  prerequisites: string[];
  roadmap: SkillRoadmapItem[];
  resources: SkillResource[];
  notes: string;
}

export interface Goal {
  id: string;
  title: string;
  horizon: GoalHorizon;
  status: "active" | "completed" | "paused" | "archived";
  dueDate: string;
  progress: number;
  milestones: Milestone[];
  projectIds: string[];
  skillIds: string[];
  dependencyIds: string[];
  notes: string;
  completedAt: string | null;
}

export interface JournalEntry {
  id: string;
  type: JournalType;
  date: string;
  title: string;
  content: string;
  achievements: string;
  reflection: string;
  mood: MoodId;
  tags: string[];
  taskId: string;
  projectId: string;
  updatedAt: string;
}

export interface XpLedgerEntry {
  id: string;
  key: string;
  amount: number;
  reason: string;
  date: string;
  skillId: string;
  createdAt: string;
}

export interface BossFight {
  id: string;
  title: string;
  description: string;
  maxHp: number;
  currentHp: number;
  rewardXp: number;
  dueDate: string;
  status: "active" | "defeated";
  defeatedAt?: string;
}

export interface Quest {
  id: string;
  type: "daily" | "weekly" | "monthly";
  title: string;
  target: number;
  progress: number;
  unit: string;
  rewardXp: number;
  periodKey: string;
  claimed: boolean;
}

export interface AchievementUnlock {
  id: string;
  unlockedAt: string;
}

export interface RpgState {
  xp: number;
  ledger: XpLedgerEntry[];
  awardedKeys: Record<string, boolean>;
  achievements: AchievementUnlock[];
  bosses: BossFight[];
  quests: Quest[];
}

export interface PlanWarning {
  type: "overdue" | "overload";
  taskId: string;
  title: string;
  shortHours?: number;
  message: string;
}

export interface PlannerReport {
  plannedAt: string;
  strategy: PlanStrategy;
  horizonDays: number;
  scheduledHours: number;
  overflowHours: number;
  beyondHorizonHours: number;
  preservedCount: number;
  newCount: number;
  explanations: string[];
  warnings: PlanWarning[];
}

export interface PlannerConfig {
  strategy: PlanStrategy;
  horizonDays: number;
  maxSessionHours: number;
  minSessionHours: number;
  breakMinutes: number;
  workStartTime: string;
  workEndTime: string;
  lastGeneratedAt: string | null;
  lastReport: PlannerReport | null;
}

export interface XpConfig {
  taskCompleteBase: number;
  taskPriorityMultiplier: Record<number, number>;
  subtaskComplete: number;
  sessionCompletePerHalfHour: number;
  habitComplete: number;
  habitStreakBonusPerDay: number;
  habitStreakBonusCap: number;
  focusPer10Min: number;
  journalEntry: number;
  milestoneComplete: number;
  goalComplete: number;
  bossDefeat: number;
  questComplete: number;
  dailyXpCap: number;
}

export interface Settings {
  appName: string;
  theme: ThemeId;
  accent: AccentId;
  radius: RadiusId;
  sidebarCollapsed: boolean;
  language: LanguageId;
  calendar: CalendarMode;
  clockFormat: ClockFormat;
  weekStartsOn: number;
  soundEnabled: boolean;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  aiBackendUrl: string;
  notifications: {
    enabled: boolean;
    deadlines: boolean;
    habits: boolean;
    focus: boolean;
    tasks: boolean;
    dailySummary: boolean;
  };
  xpConfig: XpConfig;
}

export interface SyncConfig {
  firebaseUrl: string;
  syncKey: string;
  lastSyncedAt: string | null;
}

export interface MomentumState {
  schemaVersion: number;
  meta: {
    createdAt: string;
    updatedAt: string;
    migratedFrom: string | null;
  };
  tasks: Task[];
  projects: Project[];
  habits: Habit[];
  sessions: StudySession[];
  events: CalendarEvent[];
  dailyCapacity: Record<string, number>;
  weekdayCapacity: Record<number, number>;
  focusHistory: FocusEntry[];
  skills: Skill[];
  goals: Goal[];
  journal: JournalEntry[];
  rpg: RpgState;
  planner: PlannerConfig;
  settings: Settings;
  syncConfig: SyncConfig;
}

export interface ToastItem {
  id: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
  actionLabel?: string;
  onAction?: () => void;
}
