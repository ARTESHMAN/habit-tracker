import { addDaysISO, toISODate } from "@/core/date";
import { calculateHabitStreaks, calculateHabitSuccessRate } from "@/engine/habits";
import { safeUrl } from "@/core/format";
import type { MomentumState } from "@/types/momentum";

/**
 * Optional AI service client.
 * - Never holds or embeds API keys in frontend assets.
 * - Calls the user's optional FastAPI backend (which proxies Ollama or OpenAI-compatible APIs).
 * - Falls back cleanly to deterministic local heuristics when no backend is configured.
 */

export interface ParsedHabitDraft {
  title: string;
  category: string;
  type: "binary" | "quantity" | "time";
  frequency: "daily" | "weekly" | "monthly" | "custom";
  targetValue: number;
  unit: string;
  weeklyTarget: number;
  source: "ai" | "local";
}

export interface GoalPlanDraft {
  goalTitle: string;
  tasks: Array<{ title: string; estimatedHours: number; priority: 1 | 2 | 3 | 4; dueDate: string }>;
  source: "ai" | "local";
}

export interface WeeklyAnalysisResult {
  summary: string;
  recommendations: string[];
  scheduleRisks: string[];
  source: "ai" | "local";
}

export function localParseHabit(input: string): ParsedHabitDraft {
  const lower = input.toLowerCase();
  const minMatch = lower.match(/(\d+)\s*(min|minute|minutes|m)\b/);
  const hrMatch = lower.match(/(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours)\b/);
  const qtyMatch = lower.match(/(\d+)\s*(pages?|cups?|liters?|l|km|reps?|problems?|chapters?)\b/);
  const wkMatch = lower.match(/(\d+)\s*(?:x|times?)\s*(?:a|per)?\s*week/);

  let type: ParsedHabitDraft["type"] = "binary";
  let targetValue = 1;
  let unit = "";
  if (minMatch) {
    type = "time";
    targetValue = Number(minMatch[1]);
    unit = "min";
  } else if (hrMatch) {
    type = "time";
    targetValue = Math.round(Number(hrMatch[1]) * 60);
    unit = "min";
  } else if (qtyMatch) {
    type = "quantity";
    targetValue = Number(qtyMatch[1]);
    unit = qtyMatch[2];
  }

  let category = "General";
  if (/read|study|code|learn|math|course|book/.test(lower)) category = "Study";
  else if (/run|gym|walk|water|sleep|workout|stretch/.test(lower)) category = "Health";
  else if (/journal|meditat|reflect|breathe/.test(lower)) category = "Mindfulness";

  const frequency: ParsedHabitDraft["frequency"] = wkMatch ? "weekly" : "daily";
  const weeklyTarget = wkMatch ? Math.min(7, Math.max(1, Number(wkMatch[1]))) : 5;

  return {
    title: input.trim().replace(/^./, (c) => c.toUpperCase()),
    category,
    type,
    frequency,
    targetValue,
    unit,
    weeklyTarget,
    source: "local",
  };
}

export function localGoalToPlan(goalText: string): GoalPlanDraft {
  const today = toISODate();
  const clean = goalText.trim();
  return {
    goalTitle: clean,
    source: "local",
    tasks: [
      { title: `Define scope & milestones for: ${clean}`, estimatedHours: 1, priority: 3, dueDate: addDaysISO(today, 2) },
      { title: `Research core resources & references (${clean})`, estimatedHours: 2, priority: 2, dueDate: addDaysISO(today, 4) },
      { title: `Execute first focused deliverable (${clean})`, estimatedHours: 3, priority: 3, dueDate: addDaysISO(today, 7) },
      { title: `Review progress & adjust plan (${clean})`, estimatedHours: 1, priority: 2, dueDate: addDaysISO(today, 10) },
    ],
  };
}

export function localAnalyzeWeekly(state: MomentumState): WeeklyAnalysisResult {
  const today = toISODate();
  const activeHabits = state.habits.filter((h) => !h.paused);
  const avgRate = activeHabits.length
    ? Math.round(activeHabits.reduce((s, h) => s + calculateHabitSuccessRate(h, 7, today), 0) / activeHabits.length)
    : 0;
  const focus7 = state.focusHistory
    .filter((f) => f.date >= addDaysISO(today, -6))
    .reduce((s, f) => s + f.actualMin, 0);
  const overdue = state.tasks.filter((t) => !t.archived && t.status !== "done" && t.dueDate && t.dueDate < today);
  const pendingHrs = state.tasks
    .filter((t) => !t.archived && t.status !== "done")
    .reduce((s, t) => s + t.estimatedHours, 0);
  const wkCap = Object.values(state.weekdayCapacity).reduce((s, v) => s + v, 0);

  const recommendations: string[] = [];
  const scheduleRisks: string[] = [];

  if (overdue.length > 0) {
    scheduleRisks.push(`${overdue.length} overdue quest(s) need triage or rescheduling.`);
    recommendations.push(`Clear or re-date "${overdue[0].title}" first to regain momentum.`);
  }
  if (pendingHrs > wkCap && wkCap > 0) {
    scheduleRisks.push(`Active backlog (${pendingHrs}h) exceeds weekly capacity (${wkCap}h).`);
    recommendations.push("Defer low-priority (P4) tasks or split large projects into next week.");
  }
  if (activeHabits.length > 0 && avgRate < 50) {
    recommendations.push("Habit adherence is below 50%. Try pausing secondary habits and focusing on 2 core anchors.");
  }
  if (focus7 < 60) {
    recommendations.push("Schedule one 25-minute Pomodoro block tomorrow morning to boost deep focus consistency.");
  }
  const bestHabit = [...activeHabits].sort(
    (a, b) => calculateHabitStreaks(b, today).current - calculateHabitStreaks(a, today).current,
  )[0];
  if (bestHabit && calculateHabitStreaks(bestHabit, today).current >= 3) {
    recommendations.push(`Keep protecting "${bestHabit.title}" (${calculateHabitStreaks(bestHabit, today).current}d streak).`);
  }
  if (recommendations.length === 0) {
    recommendations.push("Steady pace. Run Smart Planner on Sunday evening to lock next week's priorities.");
  }

  return {
    source: "local",
    summary: `7-day snapshot: ${focus7}m focused, ${avgRate}% habit consistency, ${state.tasks.filter((t) => t.status === "done").length} total quests completed.`,
    recommendations,
    scheduleRisks,
  };
}

async function callBackend<T>(baseUrl: string, path: string, body: unknown): Promise<T | null> {
  const clean = safeUrl(baseUrl);
  if (!clean) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(`${clean}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function parseHabitWithAI(backendUrl: string, text: string): Promise<ParsedHabitDraft> {
  const remote = await callBackend<Omit<ParsedHabitDraft, "source">>(backendUrl, "/api/ai/parse-habit", { text });
  return remote ? { ...remote, source: "ai" } : localParseHabit(text);
}

export async function planGoalWithAI(backendUrl: string, goal: string): Promise<GoalPlanDraft> {
  const remote = await callBackend<Omit<GoalPlanDraft, "source">>(backendUrl, "/api/ai/goal-plan", {
    goal,
    today: toISODate(),
  });
  return remote ? { ...remote, source: "ai" } : localGoalToPlan(goal);
}

export async function analyzeWeeklyWithAI(backendUrl: string, state: MomentumState): Promise<WeeklyAnalysisResult> {
  const summaryPayload = {
    habits: state.habits.map((h) => ({ title: h.title, rate7: calculateHabitSuccessRate(h, 7), streak: calculateHabitStreaks(h).current })),
    tasksActive: state.tasks.filter((t) => !t.archived && t.status !== "done").slice(0, 20).map((t) => ({ title: t.title, dueDate: t.dueDate, hours: t.estimatedHours, priority: t.priority })),
    focusMin7: state.focusHistory.filter((f) => f.date >= addDaysISO(toISODate(), -6)).reduce((s, f) => s + f.actualMin, 0),
    weeklyCapacityHours: Object.values(state.weekdayCapacity).reduce((s, v) => s + v, 0),
  };
  const remote = await callBackend<Omit<WeeklyAnalysisResult, "source">>(backendUrl, "/api/ai/analyze-weekly", summaryPayload);
  return remote ? { ...remote, source: "ai" } : localAnalyzeWeekly(state);
}
