import { DEFAULT_XP_CONFIG } from "../core/constants.js";
import { toISODate, getWeekStartISO, getMonthKey } from "../utils/date.js";
import { uid } from "../utils/format.js";

/**
 * Pure RPG Progression Engine with idempotent XP Ledger & Anti-Abuse Rules.
 *  - Every XP award requires a unique `key` (e.g. `task:t_123:done`).
 *  - Once awarded, toggling a task off/on cannot farm duplicate XP.
 *  - Enforces a configurable daily XP cap to prevent gaming.
 *  - Computes levels, skill levels, achievements, daily/weekly/monthly quests, and boss HP.
 */

export function xpForLevel(level) {
  const lv = Math.max(1, Number(level) || 1);
  // Smooth RPG curve: 100, 240, 420, 640, ...
  return Math.round(100 * (lv - 1) + 40 * (lv - 1) * (lv - 1) * 0.5);
}

export function getLevelInfo(totalXp = 0) {
  const xp = Math.max(0, Math.floor(Number(totalXp) || 0));
  let level = 1;
  while (xp >= xpForLevel(level + 1) && level < 999) {
    level++;
  }
  const currentLevelXp = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  const intoLevel = xp - currentLevelXp;
  const needed = Math.max(1, nextLevelXp - currentLevelXp);
  const pct = Math.min(100, Math.round((intoLevel / needed) * 100));

  const titles = [
    [1, "Apprentice"],
    [3, "Builder"],
    [6, "Practitioner"],
    [10, "Strategist"],
    [15, "Architect"],
    [22, "Master"],
    [30, "Grandmaster"],
    [45, "Legend"]
  ];
  let title = "Apprentice";
  for (const [minLv, label] of titles) {
    if (level >= minLv) title = label;
  }

  return { level, xp, intoLevel, needed, pct, title, nextLevelXp };
}

export function getSkillLevelInfo(skillXp = 0) {
  return getLevelInfo(skillXp);
}

export function getDailyXpEarned(rpg, dateISO = toISODate()) {
  if (!rpg || !Array.isArray(rpg.ledger)) return 0;
  return rpg.ledger
    .filter((entry) => entry.date === dateISO)
    .reduce((sum, entry) => sum + (Number(entry.amount) || 0), 0);
}

/**
 * Award XP idempotently. Returns { awarded: boolean, amount: number, reason: string, leveledUp: boolean, newLevel: number }.
 */
export function awardXP(state, { key, amount, reason, date = toISODate(), skillId = "" }) {
  if (!state?.rpg) return { awarded: false, amount: 0, reason: "Missing RPG state" };
  if (!key) return { awarded: false, amount: 0, reason: "Missing dedup key" };

  if (!state.rpg.awardedKeys) state.rpg.awardedKeys = {};
  if (!Array.isArray(state.rpg.ledger)) state.rpg.ledger = [];

  // Anti-abuse guard: never award twice for the same event key
  if (state.rpg.awardedKeys[key]) {
    return { awarded: false, amount: 0, reason: "Already rewarded" };
  }

  const cfg = { ...DEFAULT_XP_CONFIG, ...(state.settings?.xpConfig || {}) };
  const dailySoFar = getDailyXpEarned(state.rpg, date);
  const rawAmount = Math.max(0, Math.round(Number(amount) || 0));
  const capped = Math.max(0, Math.min(rawAmount, (cfg.dailyXpCap || 1200) - dailySoFar));

  if (capped <= 0) {
    return { awarded: false, amount: 0, reason: "Daily XP cap reached" };
  }

  const prevLevel = getLevelInfo(state.rpg.xp).level;
  state.rpg.awardedKeys[key] = true;
  state.rpg.xp = (Number(state.rpg.xp) || 0) + capped;
  state.rpg.ledger.unshift({
    id: uid("xp"),
    key,
    amount: capped,
    reason: String(reason || "Activity completed"),
    date,
    skillId,
    createdAt: new Date().toISOString()
  });

  // Keep ledger bounded to latest 500 entries (awardedKeys stays complete for anti-abuse)
  if (state.rpg.ledger.length > 500) {
    state.rpg.ledger.length = 500;
  }

  if (skillId && Array.isArray(state.skills)) {
    const sk = state.skills.find((s) => s.id === skillId);
    if (sk) sk.xp = (Number(sk.xp) || 0) + capped;
  }

  const newLevel = getLevelInfo(state.rpg.xp).level;
  return {
    awarded: true,
    amount: capped,
    reason,
    leveledUp: newLevel > prevLevel,
    newLevel
  };
}

export const ACHIEVEMENT_CATALOG = [
  { id: "first_task", title: "First Step", desc: "Complete your first task", icon: "check", check: (s) => s.tasks.some((t) => t.status === "done") },
  { id: "task_10", title: "Momentum Builder", desc: "Complete 10 tasks", icon: "zap", check: (s) => s.tasks.filter((t) => t.status === "done").length >= 10 },
  { id: "habit_streak_7", title: "Week Warrior", desc: "Reach a 7-day habit streak", icon: "flame", check: (s, ctx) => ctx.bestStreak >= 7 },
  { id: "habit_streak_30", title: "Iron Consistency", desc: "Reach a 30-day habit streak", icon: "shield", check: (s, ctx) => ctx.bestStreak >= 30 },
  { id: "focus_60", title: "Deep Focus", desc: "Log 60+ minutes of focus time", icon: "timer", check: (s) => s.focusHistory.reduce((sum, f) => sum + (Number(f.actualMin) || 0), 0) >= 60 },
  { id: "focus_600", title: "Flow Master", desc: "Log 10+ hours of focus time", icon: "sparkles", check: (s) => s.focusHistory.reduce((sum, f) => sum + (Number(f.actualMin) || 0), 0) >= 600 },
  { id: "level_5", title: "Rising Architect", desc: "Reach Level 5", icon: "trophy", check: (s) => getLevelInfo(s.rpg.xp).level >= 5 },
  { id: "planner_pro", title: "Master Strategist", desc: "Generate a smart study schedule", icon: "calendar", check: (s) => Boolean(s.planner?.lastGeneratedAt) },
  { id: "journal_5", title: "Reflective Mind", desc: "Write 5 journal entries or notes", icon: "pen", check: (s) => s.journal.length >= 5 },
  { id: "goal_done", title: "Goal Crusher", desc: "Complete a personal goal", icon: "target", check: (s) => s.goals.some((g) => g.status === "completed") },
  { id: "boss_slayer", title: "Boss Slayer", desc: "Defeat a major goal boss", icon: "shield", check: (s) => s.rpg.bosses.some((b) => b.status === "defeated") }
];

export function evaluateAchievements(state, bestStreak = 0) {
  const unlocked = new Set((state.rpg.achievements || []).map((a) => a.id));
  const newlyUnlocked = [];
  for (const def of ACHIEVEMENT_CATALOG) {
    if (unlocked.has(def.id)) continue;
    try {
      if (def.check(state, { bestStreak })) {
        state.rpg.achievements.push({ id: def.id, unlockedAt: new Date().toISOString() });
        newlyUnlocked.push(def);
        awardXP(state, {
          key: `achievement:${def.id}`,
          amount: 50,
          reason: `Achievement: ${def.title}`
        });
      }
    } catch {
      // Ignore individual check error
    }
  }
  return newlyUnlocked;
}

export function ensureActiveQuests(state, todayISO = toISODate()) {
  const weekKey = getWeekStartISO(todayISO, 1);
  const monthKey = getMonthKey(todayISO);
  if (!Array.isArray(state.rpg.quests)) state.rpg.quests = [];

  const desired = [
    { key: `d_tasks:${todayISO}`, type: "daily", title: "Complete 2 tasks", target: 2, unit: "tasks", rewardXp: 40, periodKey: todayISO },
    { key: `d_habits:${todayISO}`, type: "daily", title: "Complete 2 habits", target: 2, unit: "habits", rewardXp: 35, periodKey: todayISO },
    { key: `d_focus:${todayISO}`, type: "daily", title: "Focus for 25 minutes", target: 25, unit: "min", rewardXp: 30, periodKey: todayISO },
    { key: `w_sessions:${weekKey}`, type: "weekly", title: "Finish 5 study sessions", target: 5, unit: "sessions", rewardXp: 120, periodKey: weekKey },
    { key: `w_journal:${weekKey}`, type: "weekly", title: "Write 2 journal reflections", target: 2, unit: "entries", rewardXp: 80, periodKey: weekKey },
    { key: `m_focus:${monthKey}`, type: "monthly", title: "Log 300 focus minutes", target: 300, unit: "min", rewardXp: 250, periodKey: monthKey }
  ];

  // Keep current period quests + last 20 historical
  const existingMap = new Map(state.rpg.quests.map((q) => [q.id, q]));
  for (const d of desired) {
    if (!existingMap.has(d.key)) {
      state.rpg.quests.push({
        id: d.key,
        ...d,
        progress: 0,
        claimed: false
      });
    }
  }

  // Recompute real progress from actual state data
  const tasksToday = state.tasks.filter((t) => t.status === "done" && (t.completedAt || "").slice(0, 10) === todayISO).length;
  const habitsToday = state.habits.filter((h) => (h.completedDates || []).includes(todayISO)).length;
  const focusToday = state.focusHistory.filter((f) => f.date === todayISO).reduce((s, f) => s + (Number(f.actualMin) || 0), 0);
  const sessionsWeek = state.sessions.filter((s) => s.done && s.date >= weekKey).length;
  const journalWeek = state.journal.filter((j) => (j.date || "") >= weekKey).length;
  const focusMonth = state.focusHistory.filter((f) => (f.date || "").startsWith(monthKey)).reduce((s, f) => s + (Number(f.actualMin) || 0), 0);

  for (const q of state.rpg.quests) {
    if (q.id === `d_tasks:${todayISO}`) q.progress = tasksToday;
    else if (q.id === `d_habits:${todayISO}`) q.progress = habitsToday;
    else if (q.id === `d_focus:${todayISO}`) q.progress = focusToday;
    else if (q.id === `w_sessions:${weekKey}`) q.progress = sessionsWeek;
    else if (q.id === `w_journal:${weekKey}`) q.progress = journalWeek;
    else if (q.id === `m_focus:${monthKey}`) q.progress = focusMonth;
  }

  // Return only current-period quests for UI display
  return state.rpg.quests.filter((q) =>
    (q.type === "daily" && q.periodKey === todayISO) ||
    (q.type === "weekly" && q.periodKey === weekKey) ||
    (q.type === "monthly" && q.periodKey === monthKey)
  );
}

export function applyBossDamage(state, bossId, damage, reason = "Progress") {
  const boss = state.rpg.bosses.find((b) => b.id === bossId);
  if (!boss || boss.status === "defeated") return { defeated: false };
  boss.currentHp = Math.max(0, (Number(boss.currentHp) || 0) - Math.max(1, Number(damage) || 0));
  if (boss.currentHp === 0) {
    boss.status = "defeated";
    boss.defeatedAt = new Date().toISOString();
    const xp = awardXP(state, {
      key: `boss:${boss.id}:defeat`,
      amount: Number(boss.rewardXp) || 200,
      reason: `Defeated Boss: ${boss.title}`
    });
    return { defeated: true, xp, boss };
  }
  return { defeated: false, boss, reason };
}
