import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Play, Sparkles } from "lucide-react";
import { addDaysISO, diffDaysISO, formatDisplayDate, toISODate } from "@/core/date";
import { formatHours, formatMinutes, formatRelativeDays } from "@/core/format";
import { PRIORITY_META } from "@/core/constants";
import { buildHeatmapData, calculateHabitStreaks, getHabitProgressOnDate, isHabitDueOnDate } from "@/engine/habits";
import { getAvailableUnitsForDate } from "@/engine/planner";
import { computeActiveQuests, getDailyXpEarned, getLevelInfo } from "@/engine/rpg";
import { useMomentumStore } from "@/store/useMomentumStore";
import { Badge, Button, EmptyState, Kicker, ProgressBar, QuestCircle } from "@/components/ui/Primitives";

function greeting(lang: "en" | "fa") {
  const h = new Date().getHours();
  if (lang === "fa") return h < 12 ? "صبح بخیر" : h < 17 ? "ظهر بخیر" : h < 21 ? "عصر بخیر" : "شب بخیر";
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : h < 21 ? "Good evening" : "Good night";
}

export function DashboardView({ onNewTask }: { onNewTask: () => void }) {
  const data = useMomentumStore((s) => s.data);
  const setRoute = useMomentumStore((s) => s.setRoute);
  const setFocusTaskId = useMomentumStore((s) => s.setFocusTaskId);
  const runPlanner = useMomentumStore((s) => s.runPlanner);
  const toggleTaskDone = useMomentumStore((s) => s.toggleTaskDone);
  const toggleHabitDate = useMomentumStore((s) => s.toggleHabitDate);
  const toggleSession = useMomentumStore((s) => s.toggleSession);
  const claimQuest = useMomentumStore((s) => s.claimQuest);

  const today = toISODate();
  const lang = data.settings.language;
  const calMode = data.settings.calendar;
  const xpCfg = data.settings.xpConfig;

  const activeTasks = data.tasks.filter((t) => !t.archived && t.status !== "done");
  const doneTodayTasks = data.tasks.filter((t) => t.status === "done" && (t.completedAt || "").slice(0, 10) === today);
  const todaySessions = data.sessions.filter((s) => s.date === today);
  const plannedHrs = todaySessions.reduce((s, x) => s + x.hours, 0);
  const capHrs = getAvailableUnitsForDate({ dateISO: today, dailyCapacity: data.dailyCapacity, weekdayCapacity: data.weekdayCapacity, events: data.events }) / 2;
  const remainingCap = Math.max(0, Math.round((capHrs - plannedHrs) * 10) / 10);

  const dueHabits = data.habits.filter((h) => !h.paused && isHabitDueOnDate(h, today));
  const doneHabits = dueHabits.filter((h) => getHabitProgressOnDate(h, today).completed);
  const currentStreak = data.habits.reduce((m, h) => Math.max(m, calculateHabitStreaks(h, today).current), 0);
  const longestStreak = data.habits.reduce((m, h) => Math.max(m, calculateHabitStreaks(h, today).best), 0);

  const lv = getLevelInfo(data.rpg.xp);
  const todayXp = getDailyXpEarned(data, today);
  const filledSeg = Math.round((lv.pct / 100) * 20);
  const quests = computeActiveQuests(data, today).filter((q) => q.type === "daily");
  const heatmap = buildHeatmapData(data.habits, 80, today);
  const activeDays = heatmap.filter((c) => c.completed > 0).length;

  const totalUnits = dueHabits.length + todaySessions.length;
  const doneUnits = doneHabits.length + todaySessions.filter((s) => s.done).length;
  const statusLabel = totalUnits > 0 ? `${doneUnits} / ${totalUnits} cleared` : `${doneTodayTasks.length} completed today`;

  const focusTodayMin = data.focusHistory.filter((f) => f.date === today).reduce((s, f) => s + f.actualMin, 0);
  const focus7Min = data.focusHistory.filter((f) => f.date >= addDaysISO(today, -6)).reduce((s, f) => s + f.actualMin, 0);
  const weekRate = Math.round((heatmap.slice(-7).reduce((s, d) => s + d.ratio, 0) / 7) * 100);

  const chartData = Array.from({ length: 7 }, (_, i) => {
    const d = addDaysISO(today, i - 6);
    const ses = data.sessions.filter((s) => s.date === d);
    const planned = ses.reduce((sum, x) => sum + x.hours, 0);
    const done = Math.max(
      ses.filter((x) => x.done).reduce((sum, x) => sum + x.hours, 0),
      data.focusHistory.filter((f) => f.date === d).reduce((sum, f) => sum + f.actualMin, 0) / 60,
    );
    return { day: d.slice(8), planned: Math.round(planned * 10) / 10, done: Math.round(done * 10) / 10 };
  });

  const skillMap = new Map(data.skills.map((s) => [s.id, s]));
  const deadlines = activeTasks.filter((t) => t.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 4);

  return (
    <div className="flex flex-col">
      {/* Open Editorial Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.035em] md:text-[32px]">
            {greeting(lang)},{" "}
            <span className="font-serif text-[32px] font-normal italic text-[var(--text-secondary)] md:text-[36px]">
              {formatDisplayDate(today, calMode, lang)}
            </span>
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[12.5px] text-[var(--text-secondary)]">
            <span>{statusLabel}</span>
            <span className="h-[3px] w-[3px] rounded-full bg-[var(--text-muted)]" />
            <span>{formatHours(remainingCap)} open today</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={runPlanner}>
            <Sparkles size={13} /> Auto-Plan
          </Button>
        </div>
      </header>

      {/* Player Identity Monument */}
      <section className="grid grid-cols-1 items-center gap-6 border-y border-[var(--border)] py-6 lg:grid-cols-[1.05fr_1.45fr]">
        <div className="flex items-center gap-5">
          <div className="font-mono text-[44px] font-medium leading-none tracking-[-0.06em] md:text-[52px]">
            {String(lv.level).padStart(2, "0")}
          </div>
          <div className="h-11 w-px bg-[var(--border-strong)]" />
          <div>
            <div className="text-[16px] font-semibold tracking-tight">{lv.title}</div>
            <div className="font-mono mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span>{currentStreak}d streak</span>
              <span>·</span>
              <span>best {longestStreak}d</span>
              <span>·</span>
              <span>next: {lv.nextRank.name} (Lv.{lv.nextRank.level})</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <Kicker num="XP">Progress to level {lv.level + 1}</Kicker>
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-[11px] text-[var(--text-muted)]">{lv.intoLevel} / {lv.needed}</span>
              <span className="font-mono text-[19px] font-medium text-[var(--accent)]">{lv.xp.toLocaleString()} XP</span>
              {todayXp > 0 && <Badge tone="lime">+{todayXp} today</Badge>}
            </div>
          </div>
          <div className="grid h-[8px] grid-cols-[repeat(20,1fr)] gap-[3px]">
            {Array.from({ length: 20 }, (_, i) => (
              <div key={i} className={`rounded-[1px] transition-colors ${i < filledSeg ? "bg-[var(--accent)]" : "bg-[var(--bg-elevated)]"}`} />
            ))}
          </div>
        </div>
      </section>

      {/* Open Asymmetric Split Canvas */}
      <div className="grid grid-cols-1 border-b border-[var(--border)] lg:grid-cols-[1.55fr_0.92fr]">
        {/* Left Primary Column */}
        <div className="flex flex-col gap-9 py-7 lg:pe-9">
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
              <Kicker num="01">Daily Quests</Kicker>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] text-[var(--text-secondary)]">{statusLabel}</span>
                <Button variant="ghost" size="sm" onClick={() => setRoute("tasks")}>View all</Button>
              </div>
            </div>
            {totalUnits > 0 && <ProgressBar pct={Math.round((doneUnits / totalUnits) * 100)} />}

            {dueHabits.length === 0 && activeTasks.length === 0 ? (
              <EmptyState
                icon={<Sparkles size={18} />}
                title="Nothing queued for today"
                description="Create a quest with priority and duration, or add a recurring habit to start earning XP."
                action={<Button variant="primary" onClick={onNewTask}>Create First Quest</Button>}
              />
            ) : (
              <div className="flex flex-col">
                {dueHabits.slice(0, 6).map((h) => {
                  const prog = getHabitProgressOnDate(h, today);
                  const streak = calculateHabitStreaks(h, today);
                  const bonus = Math.min(xpCfg.habitStreakBonusCap, streak.current * xpCfg.habitStreakBonusPerDay);
                  return (
                    <div key={h.id} className={`-mx-2.5 flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border-b border-[var(--border-subtle)] px-2.5 py-3 hover:bg-[var(--bg-hover)] ${prog.completed ? "opacity-50" : ""}`}>
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <QuestCircle checked={prog.completed} onClick={() => toggleHabitDate(h.id, today)} label={`Toggle ${h.title}`} />
                        <div className="min-w-0">
                          <div className={`truncate text-[13.5px] font-medium ${prog.completed ? "line-through" : ""}`}>{h.title}</div>
                          <div className="font-mono mt-0.5 flex flex-wrap gap-2 text-[10.5px] text-[var(--text-muted)]">
                            <span>HABIT</span>
                            <span>· {h.category.toUpperCase()}</span>
                            {streak.current > 0 && <span>· {streak.current}d streak</span>}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-medium text-[var(--accent)]">+{xpCfg.habitComplete + bonus}</span>
                    </div>
                  );
                })}
                {activeTasks.slice(0, 5).map((t) => {
                  const pm = PRIORITY_META[t.priority];
                  const mult = xpCfg.taskPriorityMultiplier[t.priority] ?? 1;
                  const diff = t.dueDate ? diffDaysISO(today, t.dueDate) : null;
                  return (
                    <div key={t.id} className="-mx-2.5 flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border-b border-[var(--border-subtle)] px-2.5 py-3 last:border-b-0 hover:bg-[var(--bg-hover)]">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <QuestCircle checked={false} onClick={() => toggleTaskDone(t.id)} label={`Complete ${t.title}`} />
                        <div className="min-w-0">
                          <div className="truncate text-[13.5px] font-medium">{t.title}</div>
                          <div className="font-mono mt-0.5 flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--text-muted)]">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: pm.color }} />
                            <span>{pm.short}</span>
                            <span>· {t.category.toUpperCase()}</span>
                            <span>· {formatHours(t.estimatedHours)}</span>
                            {diff !== null && (
                              <span className={diff < 0 ? "text-[var(--danger)]" : diff === 0 ? "text-[var(--warning)]" : ""}>
                                · {formatRelativeDays(diff, lang).toUpperCase()}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-medium text-[var(--accent)]">+{Math.round(xpCfg.taskCompleteBase * mult)}</span>
                        <button
                          type="button"
                          onClick={() => { setFocusTaskId(t.id); setRoute("focus"); }}
                          className="grid h-6 w-6 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]"
                        >
                          <Play size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
              <Kicker num="02">Activity Log · 80 Days</Kicker>
              <div className="font-mono flex items-center gap-3 text-[10.5px] text-[var(--text-muted)]">
                <span>{activeDays} active day(s)</span>
                <div className="flex items-center gap-1">
                  <span>0</span>
                  {[0, 1, 2, 3, 4].map((lv) => (
                    <span key={lv} className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: `var(--heat-${lv})` }} />
                  ))}
                  <span>MAX</span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-10 gap-1 sm:grid-cols-[repeat(20,minmax(0,1fr))]">
              {heatmap.map((cell) => {
                const lvl = cell.ratio === 0 ? 0 : cell.ratio < 0.34 ? 1 : cell.ratio < 0.67 ? 2 : cell.ratio < 1 ? 3 : 4;
                return (
                  <div
                    key={cell.date}
                    title={`${cell.date}: ${cell.completed}/${cell.total} habits`}
                    className="aspect-square rounded-[2px] transition-transform hover:scale-110"
                    style={{ backgroundColor: `var(--heat-${lvl})` }}
                  />
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Telemetry Rail */}
        <aside className="flex flex-col gap-7 border-t border-[var(--border)] py-7 lg:border-s lg:border-t-0 lg:ps-8">
          <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-6">
            <div className="flex items-center justify-between">
              <Kicker>Today's Capacity</Kicker>
              <button type="button" onClick={() => setRoute("planner")} className="font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text)]">PLANNER →</button>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="font-mono text-[30px] font-medium leading-none tracking-tight">{formatHours(remainingCap)}</span>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">{formatHours(plannedHrs)} / {formatHours(capHrs)} used</span>
            </div>
            <ProgressBar pct={capHrs > 0 ? Math.round((plannedHrs / capHrs) * 100) : 0} color="var(--accent-2)" tall />
            {todaySessions.length > 0 ? (
              <div className="flex flex-col gap-1.5 pt-1">
                {todaySessions.slice(0, 5).map((s) => (
                  <div key={s.id} className={`grid grid-cols-[54px_1fr_auto] items-center gap-2 text-[12px] ${s.done ? "line-through opacity-50" : ""}`}>
                    <span className="font-mono text-[10.5px] text-[var(--text-muted)]">{s.startTime || "FLEX"}</span>
                    <span className="truncate">{s.title}</span>
                    <input type="checkbox" checked={s.done} onChange={() => toggleSession(s.id)} className="accent-[var(--accent)]" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[var(--text-muted)]">No sessions blocked today. Run Auto-Plan to allocate time.</p>
            )}
          </div>

          <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-6">
            <div className="flex items-center justify-between">
              <Kicker>Focus Engine</Kicker>
              <span className="font-mono text-[11px] text-[var(--accent)]">+{Math.max(1, Math.floor(data.settings.focusMinutes / 10)) * xpCfg.focusPer10Min} XP</span>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-[30px] font-medium leading-none tracking-tight">{String(data.settings.focusMinutes).padStart(2, "0")}:00</div>
                <div className="font-mono mt-1 text-[11px] text-[var(--text-muted)]">{formatMinutes(focusTodayMin)} logged today</div>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setRoute("focus")}>
                <Play size={12} /> Start
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-6">
            <div className="flex items-center justify-between">
              <Kicker>Skill Mastery</Kicker>
              <button type="button" onClick={() => setRoute("skills")} className="font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text)]">TREE →</button>
            </div>
            {data.skills.length === 0 ? (
              <p className="text-[12px] text-[var(--text-muted)]">Add skills to track prerequisites, roadmaps, and XP levels.</p>
            ) : (
              data.skills.slice(0, 4).map((sk) => {
                const info = getLevelInfo(sk.xp);
                const unlocked = sk.prerequisites.every((pid) => {
                  const p = skillMap.get(pid);
                  return !p || getLevelInfo(p.xp).level >= 2;
                });
                return (
                  <div key={sk.id} className={`flex flex-col gap-1.5 ${unlocked ? "" : "opacity-50"}`}>
                    <div className="flex justify-between text-[12px]">
                      <span className="truncate font-medium">{sk.name}</span>
                      <span className="font-mono text-[10.5px] text-[var(--text-muted)]">{unlocked ? `LV ${info.level}/${sk.targetLevel}` : "LOCKED"}</span>
                    </div>
                    <ProgressBar pct={info.pct} color="var(--accent-2)" />
                  </div>
                );
              })
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <Kicker>Deadlines</Kicker>
              <button type="button" onClick={() => setRoute("calendar")} className="font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text)]">CALENDAR →</button>
            </div>
            {deadlines.length === 0 ? (
              <p className="text-[12px] text-[var(--text-muted)]">No upcoming dated deadlines.</p>
            ) : (
              deadlines.map((t) => {
                const diff = diffDaysISO(today, t.dueDate);
                return (
                  <div key={t.id} className="grid grid-cols-[72px_1fr_auto] items-center gap-2 border-b border-[var(--border-subtle)] py-1.5 text-[12px] last:border-b-0">
                    <span className={`font-mono text-[10px] ${diff < 0 ? "text-[var(--danger)]" : diff <= 1 ? "text-[var(--warning)]" : "text-[var(--text-muted)]"}`}>
                      {formatRelativeDays(diff, lang).toUpperCase()}
                    </span>
                    <span className="truncate">{t.title}</span>
                    <span className="font-mono text-[10.5px] text-[var(--text-muted)]">{formatHours(t.estimatedHours)}</span>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      {/* 03 / Weekly Ledger */}
      <section className="grid grid-cols-1 gap-8 pt-7 lg:grid-cols-[1.5fr_0.9fr]">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
            <Kicker num="03">Weekly Ledger · 7 Days</Kicker>
            <div className="font-mono flex items-center gap-4 text-[10.5px] text-[var(--text-muted)]">
              <span>FOCUS {formatMinutes(focus7Min)}</span>
              <span>HABITS {weekRate}%</span>
              <button type="button" onClick={() => setRoute("analytics")} className="hover:text-[var(--text)]">REPORT →</button>
            </div>
          </div>
          <div className="h-[175px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barGap={4}>
                <XAxis dataKey="day" tick={{ fill: "#5C6472", fontSize: 11, fontFamily: "JetBrains Mono" }} axisLine={{ stroke: "rgba(255,255,255,0.08)" }} tickLine={false} />
                <Tooltip contentStyle={{ background: "#12151C", border: "1px solid rgba(255,255,255,0.14)", fontSize: 12 }} />
                <Bar dataKey="planned" name="Planned (h)" fill="rgba(125,211,232,0.28)" radius={[2, 2, 0, 0]} />
                <Bar dataKey="done" name="Completed (h)" fill="#C8F169" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
            <Kicker>Daily Challenges</Kicker>
            <button type="button" onClick={() => setRoute("rpg")} className="font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text)]">RPG →</button>
          </div>
          <div className="flex flex-col gap-3.5">
            {quests.map((q) => {
              const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
              const ready = q.progress >= q.target && !q.claimed;
              return (
                <div key={q.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-[var(--text-secondary)]">{q.title}</span>
                    {ready ? (
                      <Button variant="primary" size="sm" onClick={() => claimQuest(q.id)}>Claim +{q.rewardXp}</Button>
                    ) : (
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">{Math.min(q.progress, q.target)}/{q.target}</span>
                    )}
                  </div>
                  <ProgressBar pct={pct} color={q.progress >= q.target ? "var(--success)" : "var(--accent)"} />
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
