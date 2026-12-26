import { DEFAULT_XP_CONFIG } from "@/core/constants";
import { getMonthKey, getWeekStartISO, toISODate } from "@/core/date";
import { uid } from "@/core/format";
import type { MomentumState, Quest } from "@/types/momentum";

export function xpForLevel(level: number): number {
  const lv = Math.max(1, level);
  return Math.round(100 * (lv - 1) + 20 * (lv - 1) * (lv - 1));
}

export function getLevelInfo(totalXp: number) {
  const xp = Math.max(0, Math.floor(Number(totalXp) || 0));
  let level = 1;
  while (xp >= xpForLevel(level + 1) && level < 999) level++;
  const curStart = xpForLevel(level);
  const nextStart = xpForLevel(level + 1);
  const intoLevel = xp - curStart;
  const needed = Math.max(1, nextStart - curStart);
  const pct = Math.min(100, Math.round((intoLevel / needed) * 100));

  const ranks: Array<[number, string]> = [
    [1, "Apprentice"],
    [3, "Builder"],
    [6, "Practitioner"],
    [10, "Strategist"],
    [15, "Architect"],
    [22, "Master"],
    [30, "Grandmaster"],
    [45, "Legend"],
  ];
  let title = "Apprentice";
  let nextRank = { level: 3, name: "Builder" };
  for (const [minLv, label] of ranks) {
    if (level >= minLv) title = label;
  }
  for (const [minLv, label] of ranks) {
    if (level < minLv) {
      nextRank = { level: minLv, name: label };
      break;
    }
  }
  return { level, xp, intoLevel, needed, pct, title, nextRank };
}

export function getDailyXpEarned(state: MomentumState, dateISO = toISODate()): number {
  return state.rpg.ledger.filter((e) => e.date === dateISO).reduce((s, e) => s + e.amount, 0);
}

export function awardXP(
  state: MomentumState,
  params: { key: string; amount: number; reason: string; date?: string; skillId?: string },
) {
  const date = params.date ?? toISODate();
  if (!params.key || state.rpg.awardedKeys[params.key]) {
    return { awarded: false, amount: 0, leveledUp: false, newLevel: getLevelInfo(state.rpg.xp).level };
  }
  const cap = state.settings.xpConfig?.dailyXpCap ?? DEFAULT_XP_CONFIG.dailyXpCap;
  const earned = getDailyXpEarned(state, date);
  const capped = Math.max(0, Math.min(Math.round(params.amount), cap - earned));
  if (capped <= 0) {
    return { awarded: false, amount: 0, leveledUp: false, newLevel: getLevelInfo(state.rpg.xp).level };
  }

  const prevLv = getLevelInfo(state.rpg.xp).level;
  state.rpg.awardedKeys[params.key] = true;
  state.rpg.xp += capped;
  state.rpg.ledger.unshift({
    id: uid("xp"),
    key: params.key,
    amount: capped,
    reason: params.reason,
    date,
    skillId: params.skillId ?? "",
    createdAt: new Date().toISOString(),
  });
  if (state.rpg.ledger.length > 500) state.rpg.ledger.length = 500;
  if (params.skillId) {
    const sk = state.skills.find((x) => x.id === params.skillId);
    if (sk) sk.xp += capped;
  }
  const newLevel = getLevelInfo(state.rpg.xp).level;
  return { awarded: true, amount: capped, leveledUp: newLevel > prevLv, newLevel };
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  check: (s: MomentumState, bestStreak: number) => boolean;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first_task", title: "First Step", desc: "Complete your first quest", check: (s) => s.tasks.some((t) => t.status === "done") },
  { id: "task_10", title: "Momentum Builder", desc: "Complete 10 quests", check: (s) => s.tasks.filter((t) => t.status === "done").length >= 10 },
  { id: "habit_streak_7", title: "Week Warrior", desc: "Reach a 7-day habit streak", check: (_s, b) => b >= 7 },
  { id: "habit_streak_30", title: "Iron Consistency", desc: "Reach a 30-day habit streak", check: (_s, b) => b >= 30 },
  { id: "focus_60", title: "Deep Focus", desc: "Log 60+ focus minutes", check: (s) => s.focusHistory.reduce((sum, f) => sum + f.actualMin, 0) >= 60 },
  { id: "focus_600", title: "Flow Master", desc: "Log 10+ focus hours", check: (s) => s.focusHistory.reduce((sum, f) => sum + f.actualMin, 0) >= 600 },
  { id: "level_5", title: "Rising Architect", desc: "Reach Level 5", check: (s) => getLevelInfo(s.rpg.xp).level >= 5 },
  { id: "planner_pro", title: "Master Strategist", desc: "Generate a smart schedule", check: (s) => Boolean(s.planner.lastGeneratedAt) },
  { id: "journal_5", title: "Reflective Mind", desc: "Write 5 journal entries", check: (s) => s.journal.length >= 5 },
  { id: "goal_done", title: "Goal Crusher", desc: "Complete a goal", check: (s) => s.goals.some((g) => g.status === "completed") },
  { id: "boss_slayer", title: "Boss Slayer", desc: "Defeat a boss battle", check: (s) => s.rpg.bosses.some((b) => b.status === "defeated") },
];

export function evaluateAchievements(state: MomentumState, bestStreak: number) {
  const unlocked = new Set(state.rpg.achievements.map((a) => a.id));
  const newly: AchievementDef[] = [];
  for (const def of ACHIEVEMENTS) {
    if (unlocked.has(def.id)) continue;
    if (def.check(state, bestStreak)) {
      state.rpg.achievements.push({ id: def.id, unlockedAt: new Date().toISOString() });
      awardXP(state, { key: `achievement:${def.id}`, amount: 50, reason: `Achievement: ${def.title}` });
      newly.push(def);
    }
  }
  return newly;
}

export function computeActiveQuests(state: MomentumState, todayISO = toISODate()): Quest[] {
  const weekKey = getWeekStartISO(todayISO, 1);
  const monthKey = getMonthKey(todayISO);

  const defs: Array<Omit<Quest, "progress" | "claimed">> = [
    { id: `d_tasks:${todayISO}`, type: "daily", title: "Complete 2 quests", target: 2, unit: "quests", rewardXp: 40, periodKey: todayISO },
    { id: `d_habits:${todayISO}`, type: "daily", title: "Complete 2 habits", target: 2, unit: "habits", rewardXp: 35, periodKey: todayISO },
    { id: `d_focus:${todayISO}`, type: "daily", title: "Focus for 25 minutes", target: 25, unit: "min", rewardXp: 30, periodKey: todayISO },
    { id: `w_sessions:${weekKey}`, type: "weekly", title: "Finish 5 study sessions", target: 5, unit: "sessions", rewardXp: 120, periodKey: weekKey },
    { id: `w_journal:${weekKey}`, type: "weekly", title: "Write 2 reflections", target: 2, unit: "entries", rewardXp: 80, periodKey: weekKey },
    { id: `m_focus:${monthKey}`, type: "monthly", title: "Log 300 focus minutes", target: 300, unit: "min", rewardXp: 250, periodKey: monthKey },
  ];

  const tasksToday = state.tasks.filter((t) => t.status === "done" && (t.completedAt || "").slice(0, 10) === todayISO).length;
  const habitsToday = state.habits.filter((h) => h.completedDates.includes(todayISO)).length;
  const focusToday = state.focusHistory.filter((f) => f.date === todayISO).reduce((s, f) => s + f.actualMin, 0);
  const sesWeek = state.sessions.filter((s) => s.done && s.date >= weekKey).length;
  const jrnWeek = state.journal.filter((j) => j.date >= weekKey).length;
  const focusMonth = state.focusHistory.filter((f) => f.date.startsWith(monthKey)).reduce((s, f) => s + f.actualMin, 0);

  const progressMap: Record<string, number> = {
    [`d_tasks:${todayISO}`]: tasksToday,
    [`d_habits:${todayISO}`]: habitsToday,
    [`d_focus:${todayISO}`]: focusToday,
    [`w_sessions:${weekKey}`]: sesWeek,
    [`w_journal:${weekKey}`]: jrnWeek,
    [`m_focus:${monthKey}`]: focusMonth,
  };

  return defs.map((d) => ({
    ...d,
    progress: progressMap[d.id] || 0,
    claimed: Boolean(state.rpg.awardedKeys[`quest:${d.id}:claim`]),
  }));
}
