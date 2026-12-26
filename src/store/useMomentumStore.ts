import { create } from "zustand";
import { DEFAULT_XP_CONFIG, STORAGE_KEY } from "@/core/constants";
import { addDaysISO, toISODate } from "@/core/date";
import { uid } from "@/core/format";
import { loadPersistedState } from "@/core/migrations";
import { createDefaultState, normalizeState } from "@/core/schema";
import { calculateHabitStreaks, getHabitProgressOnDate, setHabitValueForDate } from "@/engine/habits";
import { generateSmartSchedule, rescheduleMissedSessions } from "@/engine/planner";
import { awardXP, computeActiveQuests, evaluateAchievements } from "@/engine/rpg";
import { playChime, playLevelUp } from "@/services/audio";
import type {
  BossFight,
  CalendarEvent,
  FocusEntry,
  Goal,
  Habit,
  JournalEntry,
  MomentumState,
  Project,
  RouteId,
  Skill,
  Task,
  ToastItem,
} from "@/types/momentum";

interface StoreShape {
  data: MomentumState;
  route: RouteId;
  focusTaskId: string;
  undoStack: string[];
  toasts: ToastItem[];
  migratedFrom: string | null;
  setRoute: (r: RouteId) => void;
  setFocusTaskId: (id: string) => void;
  pushToast: (message: string, type?: ToastItem["type"], actionLabel?: string, onAction?: () => void) => void;
  dismissToast: (id: string) => void;
  mutate: (fn: (draft: MomentumState) => void, recordUndo?: boolean) => void;
  undo: () => void;
  replaceAll: (next: MomentumState) => void;
  resetAll: () => void;
  // Domain actions
  addTask: (partial: Partial<Task> & { title: string }) => void;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleTaskDone: (id: string) => void;
  toggleSubtask: (taskId: string, subId: string) => void;
  deleteTask: (id: string) => void;
  addHabit: (partial: Partial<Habit> & { title: string }) => void;
  toggleHabitDate: (id: string, dateISO: string) => void;
  setHabitValue: (id: string, dateISO: string, value: number) => void;
  deleteHabit: (id: string) => void;
  runPlanner: () => void;
  rescheduleMissed: () => void;
  toggleSession: (id: string) => void;
  toggleLockSession: (id: string) => void;
  addEvent: (ev: Omit<CalendarEvent, "id">) => void;
  deleteEvent: (id: string) => void;
  logFocus: (entry: Omit<FocusEntry, "id" | "completedAt" | "date">) => void;
  claimQuest: (questId: string) => void;
  addBoss: (b: Omit<BossFight, "id" | "currentHp" | "status">) => void;
  hitBoss: (id: string, dmg?: number) => void;
  addProject: (p: Omit<Project, "id" | "createdAt">) => void;
  addGoal: (g: Omit<Goal, "id" | "completedAt">) => void;
  addSkill: (sk: Omit<Skill, "id" | "xp" | "studyMinutes">) => void;
  addJournal: (j: Omit<JournalEntry, "id" | "updatedAt">) => void;
}

function saveToStorage(state: MomentumState) {
  try {
    state.meta.updatedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Handle quota error gracefully
  }
}

function cloneState(s: MomentumState): MomentumState {
  return JSON.parse(JSON.stringify(s)) as MomentumState;
}

const VALID_INIT_ROUTES: RouteId[] = [
  "dashboard", "tasks", "habits", "planner", "calendar", "focus",
  "projects", "goals", "skills", "rpg", "analytics", "journal", "ai", "settings",
];
function readInitialRoute(): RouteId {
  if (typeof window === "undefined") return "dashboard";
  const h = window.location.hash.replace(/^#/, "") as RouteId;
  return VALID_INIT_ROUTES.includes(h) ? h : "dashboard";
}

const initial = typeof localStorage !== "undefined" ? loadPersistedState(localStorage) : { state: createDefaultState(), migrated: false, fromVersion: null };

export const useMomentumStore = create<StoreShape>((set, get) => {
  const bestStreak = (s: MomentumState) =>
    s.habits.reduce((m, h) => Math.max(m, calculateHabitStreaks(h, toISODate()).best), 0);

  const rewardToast = (s: MomentumState, res: { awarded: boolean; amount: number; leveledUp: boolean; newLevel: number }, label: string) => {
    if (res.awarded) {
      if (res.leveledUp) {
        playLevelUp(s.settings.soundEnabled);
        get().pushToast(`Level Up! Reached Level ${res.newLevel}`, "success");
      } else {
        playChime(s.settings.soundEnabled);
        get().pushToast(`${label} (+${res.amount} XP)`, "success");
      }
    }
    const unlocked = evaluateAchievements(s, bestStreak(s));
    for (const a of unlocked) get().pushToast(`Achievement: ${a.title} (+50 XP)`, "success");
  };

  return {
    data: initial.state,
    route: readInitialRoute(),
    focusTaskId: "",
    undoStack: [],
    toasts: [],
    migratedFrom: initial.migrated ? initial.fromVersion : null,

    setRoute: (route) => {
      if (typeof window !== "undefined") window.location.hash = route;
      set({ route });
    },
    setFocusTaskId: (focusTaskId) => set({ focusTaskId }),

    pushToast: (message, type = "info", actionLabel, onAction) => {
      const id = uid("tst");
      set((st) => ({ toasts: [...st.toasts.slice(-4), { id, message, type, actionLabel, onAction }] }));
      setTimeout(() => get().dismissToast(id), 3800);
    },
    dismissToast: (id) => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),

    mutate: (fn, recordUndo = false) => {
      const prev = get().data;
      const undoStack = recordUndo ? [...get().undoStack.slice(-14), JSON.stringify(prev)] : get().undoStack;
      const draft = cloneState(prev);
      fn(draft);
      saveToStorage(draft);
      set({ data: draft, undoStack });
    },

    undo: () => {
      const stack = [...get().undoStack];
      const snap = stack.pop();
      if (!snap) return;
      const restored = normalizeState(JSON.parse(snap));
      saveToStorage(restored);
      set({ data: restored, undoStack: stack });
      get().pushToast("Undid last change", "info");
    },

    replaceAll: (next) => {
      const prev = JSON.stringify(get().data);
      const norm = normalizeState(next);
      saveToStorage(norm);
      set((st) => ({ data: norm, undoStack: [...st.undoStack.slice(-10), prev] }));
    },

    resetAll: () => {
      const prev = JSON.stringify(get().data);
      const fresh = createDefaultState();
      saveToStorage(fresh);
      set((st) => ({ data: fresh, undoStack: [...st.undoStack.slice(-10), prev] }));
    },

    addTask: (partial) =>
      get().mutate((d) => {
        d.tasks.push({
          id: uid("task"),
          title: partial.title.trim(),
          status: partial.status ?? "todo",
          priority: partial.priority ?? 2,
          category: partial.category || "Study",
          projectId: partial.projectId ?? "",
          skillId: partial.skillId ?? "",
          startDate: partial.startDate ?? "",
          dueDate: partial.dueDate ?? toISODate(),
          estimatedHours: Math.max(0.5, Number(partial.estimatedHours) || 1),
          actualMinutes: 0,
          isDeadline: partial.isDeadline ?? true,
          archived: false,
          notes: partial.notes ?? "",
          subtasks: partial.subtasks ?? [],
          recurrence: partial.recurrence ?? "none",
          dependencyIds: partial.dependencyIds ?? [],
          createdAt: new Date().toISOString(),
          completedAt: null,
        });
      }, true),

    updateTask: (id, patch) =>
      get().mutate((d) => {
        const t = d.tasks.find((x) => x.id === id);
        if (t) Object.assign(t, patch);
      }, true),

    toggleTaskDone: (id) => {
      let pending: { res: any; label: string; state: MomentumState } | null = null;
      get().mutate((d) => {
        const t = d.tasks.find((x) => x.id === id);
        if (!t) return;
        if (t.status === "done") {
          t.status = "todo";
          t.completedAt = null;
        } else {
          t.status = "done";
          t.completedAt = new Date().toISOString();
          const cfg = { ...DEFAULT_XP_CONFIG, ...d.settings.xpConfig };
          const mult = cfg.taskPriorityMultiplier[t.priority] ?? 1;
          const res = awardXP(d, {
            key: `task:${t.id}:done`,
            amount: Math.round(cfg.taskCompleteBase * mult),
            reason: `Quest: ${t.title}`,
            skillId: t.skillId,
          });
          pending = { res, label: "Quest completed", state: d };
          if (t.recurrence !== "none") {
            const nextDate = addDaysISO(t.dueDate || toISODate(), t.recurrence === "daily" ? 1 : t.recurrence === "weekly" ? 7 : 30);
            d.tasks.push({ ...t, id: uid("task"), status: "todo", dueDate: nextDate, actualMinutes: 0, completedAt: null, subtasks: t.subtasks.map((s) => ({ ...s, id: uid("sub"), done: false })) });
          }
        }
      }, true);
      if (pending) rewardToast(get().data, (pending as any).res, (pending as any).label);
    },

    toggleSubtask: (taskId, subId) =>
      get().mutate((d) => {
        const t = d.tasks.find((x) => x.id === taskId);
        const s = t?.subtasks.find((x) => x.id === subId);
        if (!s || !t) return;
        s.done = !s.done;
        if (s.done) awardXP(d, { key: `sub:${t.id}:${s.id}`, amount: d.settings.xpConfig.subtaskComplete, reason: `Subtask: ${s.title}`, skillId: t.skillId });
      }),

    deleteTask: (id) => {
      get().mutate((d) => { d.tasks = d.tasks.filter((x) => x.id !== id); }, true);
      get().pushToast("Task deleted", "info", "Undo", () => get().undo());
    },

    addHabit: (partial) =>
      get().mutate((d) => {
        d.habits.push({
          id: uid("hab"),
          title: partial.title.trim(),
          category: partial.category || "General",
          type: partial.type ?? "binary",
          frequency: partial.frequency ?? "daily",
          daysOfWeek: partial.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6],
          weeklyTarget: partial.weeklyTarget ?? 5,
          targetValue: partial.targetValue ?? 1,
          unit: partial.unit ?? "",
          color: partial.color ?? "#C8F169",
          paused: false,
          notes: partial.notes ?? "",
          skillId: partial.skillId ?? "",
          completedDates: [],
          logs: {},
          createdAt: toISODate(),
        });
      }, true),

    toggleHabitDate: (id, dateISO) => {
      let info: any = null;
      get().mutate((d) => {
        const idx = d.habits.findIndex((h) => h.id === id);
        if (idx < 0) return;
        const cur = d.habits[idx];
        const wasDone = getHabitProgressOnDate(cur, dateISO).completed;
        d.habits[idx] = setHabitValueForDate(cur, dateISO, wasDone ? 0 : cur.targetValue);
        if (!wasDone) {
          const updated = d.habits[idx];
          const streak = calculateHabitStreaks(updated, dateISO).current;
          const cfg = d.settings.xpConfig;
          const bonus = Math.min(cfg.habitStreakBonusCap, Math.max(0, streak - 1) * cfg.habitStreakBonusPerDay);
          info = awardXP(d, { key: `habit:${updated.id}:${dateISO}`, amount: cfg.habitComplete + bonus, reason: `Habit: ${updated.title}`, date: dateISO, skillId: updated.skillId });
        }
      });
      if (info) rewardToast(get().data, info, "Habit logged");
    },

    setHabitValue: (id, dateISO, value) => {
      let info: any = null;
      get().mutate((d) => {
        const idx = d.habits.findIndex((h) => h.id === id);
        if (idx < 0) return;
        d.habits[idx] = setHabitValueForDate(d.habits[idx], dateISO, value);
        const h = d.habits[idx];
        if (getHabitProgressOnDate(h, dateISO).completed) {
          info = awardXP(d, { key: `habit:${h.id}:${dateISO}`, amount: d.settings.xpConfig.habitComplete, reason: `Habit: ${h.title}`, date: dateISO, skillId: h.skillId });
        }
      });
      if (info) rewardToast(get().data, info, "Habit goal met");
    },

    deleteHabit: (id) => {
      get().mutate((d) => { d.habits = d.habits.filter((h) => h.id !== id); }, true);
      get().pushToast("Habit deleted", "info", "Undo", () => get().undo());
    },

    runPlanner: () => {
      let report: any = null;
      get().mutate((d) => {
        const res = generateSmartSchedule({
          tasks: d.tasks,
          sessions: d.sessions,
          events: d.events,
          dailyCapacity: d.dailyCapacity,
          weekdayCapacity: d.weekdayCapacity,
          config: d.planner,
        });
        d.sessions = res.sessions;
        d.planner.lastGeneratedAt = new Date().toISOString();
        d.planner.lastReport = res.report;
        report = res.report;
        evaluateAchievements(d, bestStreak(d));
      }, true);
      if (report) {
        get().pushToast(
          report.warnings.length ? `Planned ${report.scheduledHours}h (${report.warnings.length} warning)` : `Planned ${report.scheduledHours}h · ${report.preservedCount} preserved`,
          report.warnings.length ? "warning" : "success",
        );
      }
    },

    rescheduleMissed: () => {
      let moved = 0;
      get().mutate((d) => {
        const res = rescheduleMissedSessions({
          sessions: d.sessions,
          dailyCapacity: d.dailyCapacity,
          weekdayCapacity: d.weekdayCapacity,
          events: d.events,
        });
        d.sessions = res.sessions;
        moved = res.movedCount;
      }, true);
      get().pushToast(moved ? `Rescheduled ${moved} session(s)` : "No missed sessions", moved ? "success" : "info");
    },

    toggleSession: (id) => {
      let info: any = null;
      get().mutate((d) => {
        const s = d.sessions.find((x) => x.id === id);
        if (!s) return;
        s.done = !s.done;
        if (s.done) {
          const halfHrs = Math.max(1, Math.round(s.hours * 2));
          const task = s.taskId ? d.tasks.find((t) => t.id === s.taskId) : undefined;
          info = awardXP(d, { key: `ses:${s.id}:done`, amount: halfHrs * d.settings.xpConfig.sessionCompletePerHalfHour, reason: `Session: ${s.title}`, skillId: task?.skillId });
        }
      });
      if (info) rewardToast(get().data, info, "Session done");
    },

    toggleLockSession: (id) => get().mutate((d) => {
      const s = d.sessions.find((x) => x.id === id);
      if (s) s.locked = !s.locked;
    }),

    addEvent: (ev) => get().mutate((d) => { d.events.push({ ...ev, id: uid("ev") }); }),
    deleteEvent: (id) => get().mutate((d) => { d.events = d.events.filter((e) => e.id !== id); }, true),

    logFocus: (entry) => {
      let info: any = null;
      get().mutate((d) => {
        const full: FocusEntry = { ...entry, id: uid("foc"), date: toISODate(), completedAt: new Date().toISOString() };
        d.focusHistory.unshift(full);
        if (full.taskId) {
          const t = d.tasks.find((x) => x.id === full.taskId);
          if (t) t.actualMinutes += full.actualMin;
        }
        const blocks = Math.max(1, Math.floor(full.actualMin / 10));
        info = awardXP(d, { key: `focus:${full.id}`, amount: blocks * d.settings.xpConfig.focusPer10Min, reason: `Focus (${full.actualMin}m)` });
      });
      if (info) rewardToast(get().data, info, `Logged ${entry.actualMin}m focus`);
    },

    claimQuest: (questId) => {
      let info: any = null;
      get().mutate((d) => {
        const q = computeActiveQuests(d).find((x) => x.id === questId);
        if (!q || q.claimed || q.progress < q.target) return;
        info = awardXP(d, { key: `quest:${q.id}:claim`, amount: q.rewardXp, reason: `Quest: ${q.title}` });
      });
      if (info) rewardToast(get().data, info, "Quest claimed");
    },

    addBoss: (b) => get().mutate((d) => {
      d.rpg.bosses.push({ ...b, id: uid("boss"), currentHp: b.maxHp, status: "active" });
    }),

    hitBoss: (id, dmg = 20) => {
      let info: any = null;
      get().mutate((d) => {
        const b = d.rpg.bosses.find((x) => x.id === id);
        if (!b || b.status === "defeated") return;
        b.currentHp = Math.max(0, b.currentHp - dmg);
        if (b.currentHp === 0) {
          b.status = "defeated";
          b.defeatedAt = new Date().toISOString();
          info = awardXP(d, { key: `boss:${b.id}:defeat`, amount: b.rewardXp, reason: `Defeated: ${b.title}` });
        }
      });
      if (info) rewardToast(get().data, info, "Boss defeated");
    },

    addProject: (p) => get().mutate((d) => { d.projects.push({ ...p, id: uid("proj"), createdAt: new Date().toISOString() }); }),
    addGoal: (g) => get().mutate((d) => { d.goals.push({ ...g, id: uid("gl"), completedAt: null }); }),
    addSkill: (sk) => get().mutate((d) => { d.skills.push({ ...sk, id: uid("sk"), xp: 0, studyMinutes: 0 }); }),
    addJournal: (j) => {
      let info: any = null;
      get().mutate((d) => {
        const id = uid("jrn");
        d.journal.unshift({ ...j, id, updatedAt: new Date().toISOString() });
        info = awardXP(d, { key: `journal:${id}`, amount: d.settings.xpConfig.journalEntry, reason: "Journal reflection", date: j.date });
      });
      if (info) rewardToast(get().data, info, "Entry saved");
    },
  };
});
