import { NAV_ITEMS, ACCENT_PRESETS, DEFAULT_XP_CONFIG } from "./core/constants.js";
import { store } from "./core/state.js";
import { bus } from "./core/events.js";
import { t, applyDirection } from "./core/i18n.js";
import { toISODate, addDaysISO, formatDisplayDate } from "./utils/date.js";
import { escapeHTML, uid } from "./utils/format.js";
import { icon, showToast, openModal } from "./utils/dom.js";
import { generateSmartSchedule } from "./engine/planner.js";
import { setHabitValueForDate, getHabitProgressOnDate, calculateHabitStreaks } from "./engine/habits.js";
import { awardXP, getLevelInfo, evaluateAchievements, ensureActiveQuests } from "./engine/rpg.js";
import { computePendingReminders } from "./services/notifications.js";
import { playLevelUp, playSubtleChime } from "./services/audio.js";

import * as dashboard from "./modules/dashboard.js";
import * as tasks from "./modules/tasks.js";
import * as habits from "./modules/habits.js";
import * as planner from "./modules/planner.js";
import * as calendar from "./modules/calendar.js";
import * as focus from "./modules/focus.js";
import * as projects from "./modules/projects.js";
import * as goals from "./modules/goals.js";
import * as skills from "./modules/skills.js";
import * as rpg from "./modules/rpg.js";
import * as analytics from "./modules/analytics.js";
import * as journal from "./modules/journal.js";
import * as settings from "./modules/settings.js";

const MODULES = {
  dashboard,
  tasks,
  habits,
  planner,
  calendar,
  focus,
  projects,
  goals,
  skills,
  rpg,
  analytics,
  journal,
  settings
};

const GROUPS = [
  { id: "core", labelKey: "group.core" },
  { id: "plan", labelKey: "group.plan" },
  { id: "grow", labelKey: "group.grow" },
  { id: "reflect", labelKey: "group.reflect" },
  { id: "system", labelKey: "group.system" }
];

let currentView = "dashboard";

function getBestStreak(state) {
  const today = toISODate();
  return state.habits.reduce((m, h) => Math.max(m, calculateHabitStreaks(h, today).best), 0);
}

function handleRewardFeedback(state, res, label = "") {
  if (res?.awarded) {
    if (res.leveledUp) {
      playLevelUp(state.settings.soundEnabled);
      showToast(`Level Up! You reached Level ${res.newLevel}!`, { type: "success", duration: 5000 });
    } else if (label) {
      playSubtleChime(state.settings.soundEnabled);
      showToast(`${label} (+${res.amount} XP)`, { type: "success" });
    }
  }
  const newly = evaluateAchievements(state, getBestStreak(state));
  for (const a of newly) {
    showToast(`Achievement Unlocked: ${a.title} (+50 XP)`, { type: "success", duration: 5000 });
  }
}

function spawnRecurringTaskIfNeeded(state, task) {
  if (!task.recurrence || task.recurrence === "none") return;
  const baseDate = task.dueDate || toISODate();
  let nextDate = addDaysISO(baseDate, 1);
  if (task.recurrence === "weekly") nextDate = addDaysISO(baseDate, 7);
  if (task.recurrence === "monthly") nextDate = addDaysISO(baseDate, 30);

  // Prevent duplicating the next occurrence
  const dup = state.tasks.some((x) => x.title === task.title && x.dueDate === nextDate && x.status !== "done");
  if (dup) return;

  state.tasks.push({
    ...task,
    id: uid("task"),
    status: "todo",
    dueDate: nextDate,
    startDate: "",
    actualMinutes: 0,
    subtasks: (task.subtasks || []).map((sub) => ({ ...sub, id: uid("sub"), done: false })),
    createdAt: new Date().toISOString(),
    completedAt: null
  });
}

// Shared cross-module actions (keeps modules cleanly decoupled)
const actions = {
  openTaskModal: (existing = null) => tasks.openTaskEditor(buildCtx(), existing),
  setFocusTask: (taskId) => focus.setSelectedTask(taskId),

  runSmartPlanner: () => {
    let report = null;
    store.update((s) => {
      const res = generateSmartSchedule({
        tasks: s.tasks,
        sessions: s.sessions,
        events: s.events,
        dailyCapacity: s.dailyCapacity,
        weekdayCapacity: s.weekdayCapacity,
        config: s.planner,
        todayISO: toISODate()
      });
      s.sessions = res.sessions;
      s.planner.lastGeneratedAt = new Date().toISOString();
      s.planner.lastReport = res.report;
      report = res.report;
      evaluateAchievements(s, getBestStreak(s));
    }, { recordUndo: true, label: "Generate smart plan" });

    if (report) {
      const warnCount = report.warnings?.length || 0;
      showToast(
        warnCount > 0
          ? `Planned ${report.scheduledHours}h (${warnCount} warning(s) — check Planner)`
          : `Smart plan built: ${report.scheduledHours}h scheduled, ${report.preservedCount} preserved`,
        { type: warnCount > 0 ? "warning" : "success", duration: 4800 }
      );
    }
  },

  completeTask: (taskId) => {
    let rewardRes = null;
    let turnedDone = false;
    store.update((s) => {
      const task = s.tasks.find((x) => x.id === taskId);
      if (!task) return;
      if (task.status === "done") {
        task.status = "todo";
        task.completedAt = null;
      } else {
        task.status = "done";
        task.completedAt = new Date().toISOString();
        turnedDone = true;
        const cfg = { ...DEFAULT_XP_CONFIG, ...(s.settings.xpConfig || {}) };
        const mult = cfg.taskPriorityMultiplier?.[task.priority] || 1;
        const amount = Math.round(cfg.taskCompleteBase * mult);
        rewardRes = awardXP(s, {
          key: `task:${task.id}:done`,
          amount,
          reason: `Completed task: ${task.title}`,
          skillId: task.skillId || ""
        });
        spawnRecurringTaskIfNeeded(s, task);
      }
      handleRewardFeedback(s, rewardRes, turnedDone ? "Task completed" : "");
    }, { recordUndo: true, label: "Toggle task" });
  },

  onTaskCompletedReward: (taskId) => {
    store.update((s) => {
      const task = s.tasks.find((x) => x.id === taskId);
      if (!task) return;
      const cfg = { ...DEFAULT_XP_CONFIG, ...(s.settings.xpConfig || {}) };
      const mult = cfg.taskPriorityMultiplier?.[task.priority] || 1;
      const res = awardXP(s, {
        key: `task:${task.id}:done`,
        amount: Math.round(cfg.taskCompleteBase * mult),
        reason: `Completed task: ${task.title}`,
        skillId: task.skillId || ""
      });
      handleRewardFeedback(s, res, "Task completed");
    }, { silent: false });
  },

  toggleSubtask: (taskId, subId) => {
    store.update((s) => {
      const task = s.tasks.find((x) => x.id === taskId);
      const sub = task?.subtasks?.find((x) => x.id === subId);
      if (!sub) return;
      sub.done = !sub.done;
      if (sub.done) {
        const cfg = { ...DEFAULT_XP_CONFIG, ...(s.settings.xpConfig || {}) };
        const res = awardXP(s, {
          key: `sub:${task.id}:${sub.id}`,
          amount: cfg.subtaskComplete,
          reason: `Subtask: ${sub.title}`,
          skillId: task.skillId || ""
        });
        handleRewardFeedback(s, res);
      }
    });
  },

  toggleSession: (sessionId) => {
    store.update((s) => {
      const ses = s.sessions.find((x) => x.id === sessionId);
      if (!ses) return;
      ses.done = !ses.done;
      if (ses.done) {
        const cfg = { ...DEFAULT_XP_CONFIG, ...(s.settings.xpConfig || {}) };
        const halfHours = Math.max(1, Math.round((Number(ses.hours) || 0.5) * 2));
        const task = ses.taskId ? s.tasks.find((t) => t.id === ses.taskId) : null;
        const res = awardXP(s, {
          key: `session:${ses.id}:done`,
          amount: halfHours * cfg.sessionCompletePerHalfHour,
          reason: `Study session: ${ses.title}`,
          skillId: task?.skillId || ""
        });
        handleRewardFeedback(s, res, "Session completed");
      }
    });
  },

  toggleHabitQuick: (habitId, dateISO = toISODate()) => {
    store.update((s) => {
      const idx = s.habits.findIndex((h) => h.id === habitId);
      if (idx < 0) return;
      const cur = s.habits[idx];
      const wasDone = getHabitProgressOnDate(cur, dateISO).completed;
      const target = Number(cur.targetValue) || 1;
      s.habits[idx] = setHabitValueForDate(cur, dateISO, wasDone ? 0 : target);
      if (!wasDone) {
        const updated = s.habits[idx];
        const cfg = { ...DEFAULT_XP_CONFIG, ...(s.settings.xpConfig || {}) };
        const streak = calculateHabitStreaks(updated, dateISO).current;
        const bonus = Math.min(cfg.habitStreakBonusCap, Math.max(0, streak - 1) * cfg.habitStreakBonusPerDay);
        const res = awardXP(s, {
          key: `habit:${updated.id}:${dateISO}`,
          amount: cfg.habitComplete + bonus,
          reason: `Habit: ${updated.title}${bonus > 0 ? ` (${streak}d streak!)` : ""}`,
          date: dateISO,
          skillId: updated.skillId || ""
        });
        handleRewardFeedback(s, res, "Habit logged");
      }
    });
  },

  onHabitCompletedReward: (habit, dateISO) => {
    store.update((s) => {
      const cfg = { ...DEFAULT_XP_CONFIG, ...(s.settings.xpConfig || {}) };
      const streak = calculateHabitStreaks(habit, dateISO).current;
      const bonus = Math.min(cfg.habitStreakBonusCap, Math.max(0, streak - 1) * cfg.habitStreakBonusPerDay);
      const res = awardXP(s, {
        key: `habit:${habit.id}:${dateISO}`,
        amount: cfg.habitComplete + bonus,
        reason: `Habit: ${habit.title}`,
        date: dateISO,
        skillId: habit.skillId || ""
      });
      handleRewardFeedback(s, res, "Habit goal met");
    });
  },

  onFocusLoggedReward: (entry) => {
    store.update((s) => {
      const cfg = { ...DEFAULT_XP_CONFIG, ...(s.settings.xpConfig || {}) };
      const blocks = Math.max(1, Math.floor((Number(entry.actualMin) || 0) / 10));
      const task = entry.taskId ? s.tasks.find((t) => t.id === entry.taskId) : null;
      const res = awardXP(s, {
        key: `focus:${entry.id}`,
        amount: blocks * cfg.focusPer10Min,
        reason: `Focus session (${entry.actualMin}m)`,
        date: entry.date,
        skillId: task?.skillId || ""
      });
      handleRewardFeedback(s, res);
    });
  },

  onJournalCreatedReward: (entryId, dateISO) => {
    store.update((s) => {
      const cfg = { ...DEFAULT_XP_CONFIG, ...(s.settings.xpConfig || {}) };
      const res = awardXP(s, {
        key: `journal:${entryId}`,
        amount: cfg.journalEntry,
        reason: "Journal reflection",
        date: dateISO
      });
      handleRewardFeedback(s, res, "Entry saved");
    });
  },

  onGoalCompletedReward: (goalId) => {
    store.update((s) => {
      const cfg = { ...DEFAULT_XP_CONFIG, ...(s.settings.xpConfig || {}) };
      const res = awardXP(s, {
        key: `goal:${goalId}:done`,
        amount: cfg.goalComplete,
        reason: "Goal completed"
      });
      handleRewardFeedback(s, res, "Goal achieved");
    });
  },

  toggleProjectMilestone: (projId, msId) => {
    store.update((s) => {
      const proj = s.projects.find((p) => p.id === projId);
      const ms = proj?.milestones?.find((m) => m.id === msId);
      if (!ms) return;
      ms.done = !ms.done;
      if (ms.done) {
        const cfg = { ...DEFAULT_XP_CONFIG, ...(s.settings.xpConfig || {}) };
        const res = awardXP(s, {
          key: `ms:${projId}:${msId}`,
          amount: cfg.milestoneComplete,
          reason: `Milestone: ${ms.title}`,
          skillId: proj.skillId || ""
        });
        handleRewardFeedback(s, res, "Milestone reached");
      }
    });
  },

  claimQuest: (questId) => {
    store.update((s) => {
      const quests = ensureActiveQuests(s, toISODate());
      const q = quests.find((x) => x.id === questId);
      if (!q || q.claimed || q.progress < q.target) return;
      q.claimed = true;
      const res = awardXP(s, {
        key: `quest:${q.id}:claim`,
        amount: q.rewardXp,
        reason: `Quest claimed: ${q.title}`
      });
      handleRewardFeedback(s, res, "Quest claimed");
    });
  }
};

function applyAppearance() {
  const s = store.get().settings;
  document.documentElement.setAttribute("data-theme", s.theme || "dark");
  document.documentElement.setAttribute("data-radius", s.radius || "balanced");
  applyDirection(s.language || "en");

  const preset = ACCENT_PRESETS.find((p) => p.id === s.accent) || ACCENT_PRESETS[0];
  document.documentElement.style.setProperty("--accent", preset.hex);
  document.documentElement.style.setProperty("--accent-hover", preset.hover || preset.hex);
  document.documentElement.style.setProperty("--accent-ink", preset.ink || "#0B0D12");
  document.documentElement.style.setProperty("--accent-soft", preset.soft);
  document.documentElement.style.setProperty("--accent-border", preset.hex + "47");

  document.getElementById("sidebar")?.classList.toggle("collapsed", Boolean(s.sidebarCollapsed));

  const appNameEl = document.getElementById("sidebar-app-name");
  if (appNameEl) appNameEl.textContent = s.appName || "Momentum";
  document.title = `${s.appName || "Momentum"} — Personal OS`;
}

function renderChrome() {
  const state = store.get();
  const lang = state.settings.language || "en";
  const calMode = state.settings.calendar || "gregorian";
  const activeTaskCount = state.tasks.filter((x) => !x.archived && x.status !== "done").length;
  const dueHabits = state.habits.filter((h) => !h.paused && !(h.completedDates || []).includes(toISODate())).length;

  const badgeMap = {
    tasks: activeTaskCount || "",
    habits: dueHabits || ""
  };

  // Sidebar nav
  const navEl = document.getElementById("sidebar-nav");
  if (navEl) {
    navEl.innerHTML = GROUPS.map((g) => {
      const items = NAV_ITEMS.filter((it) => it.group === g.id);
      return `
        <div class="nav-group">
          <div class="nav-group-label">${t(g.labelKey, lang)}</div>
          ${items.map((it) => `
            <button type="button" class="nav-item ${currentView === it.id ? "active" : ""}" data-route="${it.id}">
              ${icon(it.icon, 16)}
              <span>${t(it.labelKey, lang)}</span>
              ${badgeMap[it.id] ? `<span class="nav-badge">${badgeMap[it.id]}</span>` : ""}
            </button>
          `).join("")}
        </div>
      `;
    }).join("");

    navEl.querySelectorAll("[data-route]").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.route));
    });
  }

  // Mobile bottom nav (top 5 core views)
  const mobileNav = document.getElementById("mobile-bottom-nav");
  if (mobileNav) {
    const quick = ["dashboard", "tasks", "habits", "calendar", "focus"];
    mobileNav.innerHTML = quick.map((id) => {
      const it = NAV_ITEMS.find((x) => x.id === id);
      return `
        <button type="button" class="mobile-nav-btn ${currentView === id ? "active" : ""}" data-route="${id}">
          ${icon(it.icon, 18)}
          <span>${t(it.labelKey, lang).split(" ")[0]}</span>
        </button>
      `;
    }).join("");
    mobileNav.querySelectorAll("[data-route]").forEach((btn) => {
      btn.addEventListener("click", () => navigate(btn.dataset.route));
    });
  }

  // XP footer
  const lv = getLevelInfo(state.rpg.xp);
  const lvPill = document.getElementById("sb-level-pill");
  const lvEl = document.getElementById("sb-level");
  const xpTxt = document.getElementById("sb-xp-text");
  const xpBar = document.getElementById("sb-xp-bar");
  if (lvPill) lvPill.textContent = String(lv.level).padStart(2, "0");
  if (lvEl) lvEl.textContent = `Lv. ${lv.level} · ${lv.title}`;
  if (xpTxt) xpTxt.textContent = `${lv.intoLevel}/${lv.needed}`;
  if (xpBar) xpBar.style.width = `${lv.pct}%`;

  // Topbar
  const titleEl = document.getElementById("topbar-title");
  if (titleEl) titleEl.textContent = t(`nav.${currentView}`, lang);
  const dateEl = document.getElementById("topbar-date");
  if (dateEl) dateEl.textContent = formatDisplayDate(toISODate(), calMode, lang);

  const undoBtn = document.getElementById("btn-quick-undo");
  if (undoBtn) undoBtn.classList.toggle("hidden", !store.canUndo());
}

function buildCtx() {
  return {
    state: store.get(),
    store,
    navigate,
    actions,
    applyAppearance
  };
}

function renderActiveView() {
  const container = document.getElementById("view-container");
  if (!container) return;
  const mod = MODULES[currentView] || MODULES.dashboard;
  renderChrome();
  mod.render(container, buildCtx());
}

function navigate(route) {
  if (!MODULES[route]) route = "dashboard";
  currentView = route;
  window.location.hash = route;
  closeMobileSidebar();
  renderActiveView();
  document.getElementById("view-container")?.scrollTo?.(0, 0);
}

function closeMobileSidebar() {
  document.getElementById("sidebar")?.classList.remove("open");
  document.getElementById("sidebar-backdrop")?.classList.remove("open");
}

function bindGlobalControls() {
  document.getElementById("btn-mobile-menu")?.addEventListener("click", () => {
    document.getElementById("sidebar")?.classList.toggle("open");
    document.getElementById("sidebar-backdrop")?.classList.toggle("open");
  });
  document.getElementById("sidebar-backdrop")?.addEventListener("click", closeMobileSidebar);
  document.getElementById("btn-sidebar-collapse")?.addEventListener("click", () => {
    store.update((s) => { s.settings.sidebarCollapsed = !s.settings.sidebarCollapsed; }, { silent: true });
    applyAppearance();
  });
  document.getElementById("sidebar-xp-box")?.addEventListener("click", () => navigate("rpg"));

  document.getElementById("btn-quick-add-task")?.addEventListener("click", () => actions.openTaskModal());
  document.getElementById("btn-quick-focus")?.addEventListener("click", () => navigate("focus"));
  document.getElementById("btn-quick-undo")?.addEventListener("click", () => {
    const label = store.undo();
    if (label) showToast(`Undid: ${label === true ? "last change" : label}`, { type: "info" });
  });

  document.getElementById("btn-quick-reminders")?.addEventListener("click", () => {
    const reminders = computePendingReminders(store.get(), toISODate());
    openModal({
      title: "Reminders & Summary",
      hideFooter: true,
      bodyHTML: reminders.length === 0
        ? `<p class="text-sm text-muted">You're all clear — no urgent reminders right now.</p>`
        : `<div class="stack" style="gap:7px">${reminders.map((r) => `
          <div class="callout callout-${r.severity === "danger" ? "danger" : r.severity === "warning" ? "warning" : "info"}">
            ${icon("bell", 15)} <span>${escapeHTML(r.text)}</span>
          </div>
        `).join("")}</div>`
    });
  });

  // Keyboard shortcuts (ignored when typing in inputs)
  document.addEventListener("keydown", (e) => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select" || e.ctrlKey || e.metaKey) return;
    if (e.key === "n") actions.openTaskModal();
    if (e.key === "g") navigate("dashboard");
    if (e.key === "t") navigate("tasks");
    if (e.key === "c") navigate("calendar");
    if (e.key === "f") navigate("focus");
  });

  // Reactive re-render on state change
  bus.on("state:changed", () => renderActiveView());
  bus.on("storage:error", (err) => showToast(err, { type: "error", duration: 6000 }));

  window.addEventListener("hashchange", () => {
    const h = window.location.hash.replace(/^#/, "");
    if (MODULES[h] && h !== currentView) {
      currentView = h;
      renderActiveView();
    }
  });
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

function boot() {
  store.init();
  applyAppearance();
  bindGlobalControls();

  const initialHash = window.location.hash.replace(/^#/, "");
  if (MODULES[initialHash]) currentView = initialHash;

  renderActiveView();
  registerServiceWorker();

  if (store.migrationInfo) {
    showToast(`Upgraded your existing data safely from ${store.migrationInfo.from}!`, { type: "success", duration: 5500 });
  }
}

boot();
