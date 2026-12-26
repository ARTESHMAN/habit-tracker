import { toISODate, diffDaysISO, addDaysISO, formatDisplayDate } from "../utils/date.js";
import { escapeHTML, formatHours, formatMinutes, formatRelativeDays } from "../utils/format.js";
import { icon, renderEmptyState, openModal } from "../utils/dom.js";
import { PRIORITY_META, DEFAULT_DASHBOARD_WIDGETS, DEFAULT_XP_CONFIG } from "../core/constants.js";
import { getAvailableUnitsForDate } from "../engine/planner.js";
import { getHabitProgressOnDate, calculateHabitStreaks, isHabitDueOnDate, buildHeatmapData } from "../engine/habits.js";
import { getLevelInfo, getSkillLevelInfo, getDailyXpEarned, ensureActiveQuests } from "../engine/rpg.js";

function getGreeting(lang = "en") {
  const hr = new Date().getHours();
  if (lang === "fa") {
    if (hr < 12) return "صبح بخیر";
    if (hr < 17) return "ظهر بخیر";
    if (hr < 21) return "عصر بخیر";
    return "شب بخیر";
  }
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  if (hr < 21) return "Good evening";
  return "Good night";
}

function getNextRankTitle(level) {
  const ladder = [
    [3, "Builder"],
    [6, "Practitioner"],
    [10, "Strategist"],
    [15, "Architect"],
    [22, "Master"],
    [30, "Grandmaster"],
    [45, "Legend"]
  ];
  for (const [lv, name] of ladder) {
    if (level < lv) return { lv, name };
  }
  return { lv: level + 1, name: "Ascendant" };
}

export function render(container, ctx) {
  const { state, navigate, actions } = ctx;
  const today = toISODate();
  const lang = state.settings.language || "en";
  const calMode = state.settings.calendar || "gregorian";
  const xpCfg = { ...DEFAULT_XP_CONFIG, ...(state.settings.xpConfig || {}) };

  const widgets = (state.settings.dashboardWidgets || DEFAULT_DASHBOARD_WIDGETS)
    .filter((w) => w.visible !== false);
  const hasWidget = (id) => widgets.some((w) => w.id === id);

  // Real computed metrics
  const activeTasks = state.tasks.filter((t) => !t.archived && t.status !== "done");
  const doneTodayTasks = state.tasks.filter((t) => t.status === "done" && (t.completedAt || "").slice(0, 10) === today);
  const todaySessions = state.sessions.filter((s) => s.date === today);
  const todayPlannedHours = todaySessions.reduce((s, x) => s + (Number(x.hours) || 0), 0);
  const dailyCapHours = getAvailableUnitsForDate({
    dateISO: today,
    dailyCapacity: state.dailyCapacity,
    weekdayCapacity: state.weekdayCapacity,
    events: state.events
  }) / 2;
  const remainingCapHours = Math.max(0, Math.round((dailyCapHours - todayPlannedHours) * 10) / 10);
  const capFillPct = dailyCapHours > 0 ? Math.min(100, Math.round((todayPlannedHours / dailyCapHours) * 100)) : 0;

  const dueHabitsToday = state.habits.filter((h) => !h.paused && isHabitDueOnDate(h, today));
  const doneHabitsToday = dueHabitsToday.filter((h) => getHabitProgressOnDate(h, today).completed);
  const currentStreak = state.habits.reduce((m, h) => Math.max(m, calculateHabitStreaks(h, today).current), 0);
  const longestStreak = state.habits.reduce((m, h) => Math.max(m, calculateHabitStreaks(h, today).best), 0);

  const heatmap = buildHeatmapData(state.habits, 80, today);
  const activeDaysInWindow = heatmap.filter((c) => c.completed > 0).length;
  const last7 = heatmap.slice(-7);
  const weeklyRate = last7.length
    ? Math.round((last7.reduce((s, d) => s + d.ratio, 0) / last7.length) * 100)
    : 0;

  const focusTodayMin = state.focusHistory
    .filter((f) => f.date === today)
    .reduce((sum, f) => sum + (Number(f.actualMin) || 0), 0);
  const focus7Min = state.focusHistory
    .filter((f) => (f.date || "") >= addDaysISO(today, -6))
    .reduce((sum, f) => sum + (Number(f.actualMin) || 0), 0);
  const focusMinCfg = Number(state.settings.focusMinutes) || 25;
  const focusXpPreview = Math.max(1, Math.floor(focusMinCfg / 10)) * xpCfg.focusPer10Min;

  const levelInfo = getLevelInfo(state.rpg.xp);
  const nextRank = getNextRankTitle(levelInfo.level);
  const todayXp = getDailyXpEarned(state.rpg, today);
  const filledSegments = Math.round((levelInfo.pct / 100) * 20);
  const dailyChallenges = ensureActiveQuests(state, today).filter((q) => q.type === "daily");

  // Single unified daily progress metric (no duplication!)
  const totalTodayUnits = dueHabitsToday.length + todaySessions.length;
  const doneTodayUnits = doneHabitsToday.length + todaySessions.filter((s) => s.done).length;
  const questsDoneLabel = totalTodayUnits > 0
    ? `${doneTodayUnits} / ${totalTodayUnits} cleared`
    : `${doneTodayTasks.length} completed today`;
  const questBarPct = totalTodayUnits > 0 ? Math.round((doneTodayUnits / totalTodayUnits) * 100) : (doneTodayTasks.length ? 100 : 0);

  // Weekly 7-day chart series
  const weekBars = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDaysISO(today, -i);
    const ses = state.sessions.filter((s) => s.date === d);
    const planned = ses.reduce((sum, x) => sum + (Number(x.hours) || 0), 0);
    const done = ses.filter((x) => x.done).reduce((sum, x) => sum + (Number(x.hours) || 0), 0);
    const focH = state.focusHistory.filter((f) => f.date === d).reduce((sum, f) => sum + (Number(f.actualMin) || 0), 0) / 60;
    weekBars.push({ date: d, planned, done: Math.max(done, focH) });
  }
  const maxBar = Math.max(1, ...weekBars.map((b) => Math.max(b.planned, b.done)));

  // Skills preview
  const skillMap = new Map(state.skills.map((s) => [s.id, s]));
  const previewSkills = state.skills.slice(0, 4).map((sk) => {
    const info = getSkillLevelInfo(sk.xp);
    const unlocked = (sk.prerequisites || []).every((pid) => {
      const pre = skillMap.get(pid);
      return !pre || getSkillLevelInfo(pre.xp).level >= 2;
    });
    return { ...sk, info, unlocked };
  });

  const deadlines = activeTasks
    .filter((t) => t.dueDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 4);

  const greeting = getGreeting(lang);
  const dateDisplay = formatDisplayDate(today, calMode, lang);
  const openAttention = activeTasks.filter((t) => t.dueDate && diffDaysISO(today, t.dueDate) <= 1).length;

  container.innerHTML = `
    <!-- Editorial Header (Open Canvas) -->
    <header class="ed-header">
      <div>
        <h1 class="ed-greeting">${greeting}, <span class="serif-italic">${escapeHTML(dateDisplay)}</span></h1>
        <div class="ed-subline">
          <span>${questsDoneLabel}</span>
          <span class="ed-dot"></span>
          <span>${formatHours(remainingCapHours)} open today</span>
          ${openAttention > 0 ? `<span class="ed-dot"></span><span class="text-warning">${openAttention} urgent deadline(s)</span>` : ""}
        </div>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-ghost btn-sm" id="dash-customize">${icon("settings", 13)} Layout</button>
        <button type="button" class="btn btn-secondary btn-sm" id="dash-build-plan">${icon("sparkles", 13)} Auto-Plan</button>
      </div>
    </header>

    <!-- Player Identity Monument (Full-Width Hairline Band, Zero Card Box) -->
    ${hasWidget("kpis") ? `
      <section class="player-band" aria-label="Player progression">
        <div class="player-monument">
          <div class="level-numeral">${String(levelInfo.level).padStart(2, "0")}</div>
          <div class="level-divider"></div>
          <div class="player-meta-block">
            <div class="player-rank">${escapeHTML(levelInfo.title)}</div>
            <div class="player-streak-line">
              <span>${currentStreak}d streak</span>
              <span>·</span>
              <span>best ${longestStreak}d</span>
              <span>·</span>
              <span>next rank: ${escapeHTML(nextRank.name)} (Lv.${nextRank.lv})</span>
            </div>
          </div>
        </div>

        <div class="player-track-wrap">
          <div class="xp-telemetry-row">
            <span class="section-kicker"><span class="k-num">XP</span> PROGRESS TO LEVEL ${levelInfo.level + 1}</span>
            <div class="row" style="gap:14px">
              <span class="mono text-xs text-muted">${levelInfo.intoLevel} / ${levelInfo.needed}</span>
              <span class="xp-total-big">${levelInfo.xp.toLocaleString()} XP</span>
              ${todayXp > 0 ? `<span class="badge badge-accent">+${todayXp} today</span>` : ""}
            </div>
          </div>
          <div class="segmented-track" role="progressbar" aria-valuenow="${levelInfo.pct}" aria-valuemin="0" aria-valuemax="100">
            ${Array.from({ length: 20 }, (_, i) => `<div class="seg ${i < filledSegments ? "filled" : ""}"></div>`).join("")}
          </div>
        </div>
      </section>
    ` : ""}

    <!-- Open Asymmetric Split Canvas -->
    <div class="split-canvas">
      <!-- Primary Column -->
      <div class="canvas-main">
        <!-- 01 / Daily Quests -->
        ${(hasWidget("habits_today") || hasWidget("active_tasks")) ? `
          <section class="ed-section">
            <div class="ed-section-head">
              <span class="section-kicker"><span class="k-num">01</span> DAILY QUESTS</span>
              <div class="row" style="gap:12px">
                <span class="mono text-xs text-secondary">${questsDoneLabel}</span>
                <button type="button" class="btn btn-ghost btn-sm" data-nav="tasks">View all</button>
              </div>
            </div>
            ${totalTodayUnits > 0 ? `<div class="progress-bar"><div class="progress-fill" style="width:${questBarPct}%"></div></div>` : ""}

            ${(dueHabitsToday.length === 0 && activeTasks.length === 0) ? renderEmptyState({
              iconName: "sparkles",
              title: "Nothing queued for today",
              description: "Create a quest with a priority and time estimate, or add a recurring habit to begin earning XP.",
              actionLabel: "Create First Quest",
              actionAttr: 'id="dash-empty-quest"'
            }) : `
              <div class="quest-ledger">
                ${dueHabitsToday.slice(0, 6).map((h) => {
                  const prog = getHabitProgressOnDate(h, today);
                  const streak = calculateHabitStreaks(h, today);
                  const bonus = Math.min(xpCfg.habitStreakBonusCap, Math.max(0, streak.current) * xpCfg.habitStreakBonusPerDay);
                  return `
                    <div class="quest-row ${prog.completed ? "done" : ""}">
                      <div class="quest-left">
                        <button type="button" class="quest-check ${prog.completed ? "done" : ""}" data-dash-toggle-habit="${escapeHTML(h.id)}" aria-label="Toggle habit">${icon("check", 11)}</button>
                        <div style="min-width:0;flex:1">
                          <div class="quest-title truncate">${escapeHTML(h.title)}</div>
                          <div class="quest-sub">
                            <span>HABIT</span>
                            <span>·</span>
                            <span>${escapeHTML(h.category.toUpperCase())}</span>
                            ${h.type !== "binary" ? `<span>· ${prog.value}/${prog.target} ${escapeHTML(h.unit)}</span>` : ""}
                            ${streak.current > 0 ? `<span>· ${streak.current}${streak.unit || "d"} streak</span>` : ""}
                          </div>
                        </div>
                      </div>
                      <span class="xp-mono">+${xpCfg.habitComplete + bonus}</span>
                    </div>
                  `;
                }).join("")}

                ${[...activeTasks]
                  .sort((a, b) => (b.priority - a.priority) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
                  .slice(0, 5)
                  .map((t) => {
                    const pm = PRIORITY_META[t.priority] || PRIORITY_META[2];
                    const mult = xpCfg.taskPriorityMultiplier?.[t.priority] || 1;
                    const xp = Math.round(xpCfg.taskCompleteBase * mult);
                    const diff = t.dueDate ? diffDaysISO(today, t.dueDate) : null;
                    return `
                      <div class="quest-row">
                        <div class="quest-left">
                          <button type="button" class="quest-check" data-dash-complete-task="${escapeHTML(t.id)}" aria-label="Complete task">${icon("check", 11)}</button>
                          <div style="min-width:0;flex:1">
                            <div class="quest-title truncate">${escapeHTML(t.title)}</div>
                            <div class="quest-sub">
                              <span class="prio-pip" style="background:${pm.color}"></span>
                              <span>${pm.short}</span>
                              <span>·</span>
                              <span>${escapeHTML(t.category.toUpperCase())}</span>
                              <span>·</span>
                              <span>${formatHours(t.estimatedHours)}</span>
                              ${diff !== null ? `<span class="${diff < 0 ? "text-danger" : diff === 0 ? "text-warning" : ""}">· ${formatRelativeDays(diff, lang).toUpperCase()}</span>` : ""}
                            </div>
                          </div>
                        </div>
                        <div class="row" style="gap:10px">
                          <span class="xp-mono">+${xp}</span>
                          <button type="button" class="btn-icon" style="width:24px;height:24px" data-dash-focus-task="${escapeHTML(t.id)}" title="Focus">${icon("play", 11)}</button>
                        </div>
                      </div>
                    `;
                  }).join("")}
              </div>
            `}
          </section>
        ` : ""}

        <!-- 02 / Activity Log Heatmap -->
        <section class="ed-section">
          <div class="ed-section-head">
            <span class="section-kicker"><span class="k-num">02</span> ACTIVITY LOG · 80 DAYS</span>
            <div class="row" style="gap:14px">
              <span class="mono text-xs text-muted">${activeDaysInWindow} active day(s)</span>
              <div class="heatmap-legend">
                <span>0</span>
                <span class="heatmap-swatch"></span>
                <span class="heatmap-swatch lv1"></span>
                <span class="heatmap-swatch lv2"></span>
                <span class="heatmap-swatch lv3"></span>
                <span class="heatmap-swatch lv4"></span>
                <span>MAX</span>
              </div>
            </div>
          </div>
          <div class="heatmap-grid wide">
            ${heatmap.map((cell) => {
              const lv = cell.ratio === 0 ? "" : cell.ratio < 0.34 ? "lv1" : cell.ratio < 0.67 ? "lv2" : cell.ratio < 1 ? "lv3" : "lv4";
              return `<div class="heatmap-cell ${lv}" title="${cell.date}: ${cell.completed}/${cell.total} habits"></div>`;
            }).join("")}
          </div>
        </section>
      </div>

      <!-- Right Telemetry Rail -->
      <aside class="canvas-rail">
        <!-- Capacity & Timeline -->
        ${hasWidget("today_plan") ? `
          <div class="rail-block">
            <div class="row-between">
              <span class="section-kicker">TODAY'S CAPACITY</span>
              <button type="button" class="mono text-xs text-muted" data-nav="planner" style="letter-spacing:.06em">PLANNER →</button>
            </div>
            <div class="cap-figure">
              <span class="cap-big">${formatHours(remainingCapHours)}</span>
              <span class="mono text-xs text-muted">${formatHours(todayPlannedHours)} / ${formatHours(dailyCapHours)} used</span>
            </div>
            <div class="cap-bar"><div class="cap-bar-fill" style="width:${capFillPct}%"></div></div>
            ${todaySessions.length === 0 ? `<p class="text-xs text-muted mt-1">No sessions blocked today. Click Auto-Plan to generate a conflict-free schedule.</p>` : `
              <div class="mt-1">
                ${todaySessions.slice(0, 5).map((s) => `
                  <div class="tl-row ${s.done ? "done" : ""}">
                    <span class="tl-time">${s.startTime ? escapeHTML(s.startTime) : "FLEX"}</span>
                    <span class="truncate">${escapeHTML(s.title)}</span>
                    <input type="checkbox" ${s.done ? "checked" : ""} data-dash-toggle-session="${escapeHTML(s.id)}" aria-label="Toggle session" />
                  </div>
                `).join("")}
              </div>
            `}
          </div>
        ` : ""}

        <!-- Minimal Focus Engine Instrument -->
        ${hasWidget("focus_quick") ? `
          <div class="rail-block">
            <div class="row-between">
              <span class="section-kicker">FOCUS ENGINE</span>
              <span class="xp-mono">+${focusXpPreview} XP</span>
            </div>
            <div class="row-between">
              <div>
                <div class="mono" style="font-size:2rem;font-weight:500;letter-spacing:-0.04em;line-height:1">${String(focusMinCfg).padStart(2, "0")}:00</div>
                <div class="mono text-xs text-muted mt-1">${formatMinutes(focusTodayMin)} logged today</div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" data-nav="focus">${icon("play", 12)} Start</button>
            </div>
          </div>
        ` : ""}

        <!-- Skill Mastery Tracks -->
        <div class="rail-block">
          <div class="row-between">
            <span class="section-kicker">SKILL MASTERY</span>
            <button type="button" class="mono text-xs text-muted" data-nav="skills" style="letter-spacing:.06em">TREE →</button>
          </div>
          ${previewSkills.length === 0 ? `<p class="text-xs text-muted">Define skills to track prerequisites, roadmaps, and XP levels.</p>` : `
            <div class="stack" style="gap:11px">
              ${previewSkills.map((sk) => `
                <div class="skill-line ${sk.unlocked ? "" : "locked"}">
                  <div class="row-between text-xs">
                    <span class="fw-500 truncate">${escapeHTML(sk.name)}</span>
                    <span class="mono text-muted">${sk.unlocked ? `LV ${sk.info.level}/${sk.targetLevel}` : "LOCKED"}</span>
                  </div>
                  <div class="progress-bar"><div class="progress-fill cyan" style="width:${sk.info.pct}%"></div></div>
                </div>
              `).join("")}
            </div>
          `}
        </div>

        <!-- Upcoming Deadlines -->
        ${hasWidget("upcoming_deadlines") ? `
          <div class="rail-block">
            <div class="row-between">
              <span class="section-kicker">DEADLINES</span>
              <button type="button" class="mono text-xs text-muted" data-nav="calendar" style="letter-spacing:.06em">CALENDAR →</button>
            </div>
            ${deadlines.length === 0 ? `<p class="text-xs text-muted">No upcoming dated deadlines.</p>` : `
              <div>
                ${deadlines.map((t) => {
                  const diff = diffDaysISO(today, t.dueDate);
                  return `
                    <div class="tl-row">
                      <span class="tl-time ${diff < 0 ? "text-danger" : diff <= 1 ? "text-warning" : ""}">${formatRelativeDays(diff, lang).toUpperCase()}</span>
                      <span class="truncate">${escapeHTML(t.title)}</span>
                      <span class="mono text-xs text-muted">${formatHours(t.estimatedHours)}</span>
                    </div>
                  `;
                }).join("")}
              </div>
            `}
          </div>
        ` : ""}
      </aside>
    </div>

    <!-- 03 / Weekly Ledger Full-Width Band -->
    ${(hasWidget("weekly_progress") || hasWidget("rpg_card")) ? `
      <section class="ledger-band">
        <div class="ed-section">
          <div class="ed-section-head">
            <span class="section-kicker"><span class="k-num">03</span> WEEKLY LEDGER · 7 DAYS</span>
            <div class="row" style="gap:14px">
              <span class="mono text-xs text-muted">FOCUS ${formatMinutes(focus7Min)}</span>
              <span class="mono text-xs text-muted">HABITS ${weeklyRate}%</span>
              <button type="button" class="mono text-xs text-muted" data-nav="analytics">REPORT →</button>
            </div>
          </div>
          <div class="bar-chart">
            ${weekBars.map((w) => `
              <div class="bar-col" title="${w.date}: ${formatHours(w.done)} active / ${formatHours(w.planned)} planned">
                <div class="bar-pair">
                  <div class="bar planned" style="height:${w.planned > 0 ? Math.max(6, Math.round((w.planned / maxBar) * 100)) : 2}%"></div>
                  <div class="bar done" style="height:${w.done > 0 ? Math.max(6, Math.round((w.done / maxBar) * 100)) : 2}%"></div>
                </div>
                <span class="bar-label">${w.date.slice(8)}</span>
              </div>
            `).join("")}
          </div>
        </div>

        <div class="ed-section">
          <div class="ed-section-head">
            <span class="section-kicker">DAILY CHALLENGES</span>
            <button type="button" class="mono text-xs text-muted" data-nav="rpg">RPG →</button>
          </div>
          <div class="stack" style="gap:12px">
            ${dailyChallenges.map((q) => {
              const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
              const ready = q.progress >= q.target && !q.claimed;
              return `
                <div style="display:flex;flex-direction:column;gap:6px">
                  <div class="row-between text-xs">
                    <span class="text-secondary">${escapeHTML(q.title)}</span>
                    ${ready
                      ? `<button type="button" class="btn btn-primary btn-sm" data-claim-quest="${escapeHTML(q.id)}">Claim +${q.rewardXp}</button>`
                      : `<span class="mono text-muted">${Math.min(q.progress, q.target)}/${q.target}</span>`}
                  </div>
                  <div class="progress-bar"><div class="progress-fill ${q.progress >= q.target ? "success" : ""}" style="width:${pct}%"></div></div>
                </div>
              `;
            }).join("")}
          </div>
        </div>
      </section>
    ` : ""}
  `;

  // Wire events
  container.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.nav));
  });
  container.querySelector("#dash-new-task")?.addEventListener("click", () => actions.openTaskModal());
  container.querySelector("#dash-empty-quest")?.addEventListener("click", () => actions.openTaskModal());
  container.querySelector("#dash-build-plan")?.addEventListener("click", () => actions.runSmartPlanner());

  container.querySelectorAll("[data-dash-toggle-session]").forEach((cb) => {
    cb.addEventListener("change", () => actions.toggleSession(cb.dataset.dashToggleSession));
  });
  container.querySelectorAll("[data-dash-complete-task]").forEach((btn) => {
    btn.addEventListener("click", () => actions.completeTask(btn.dataset.dashCompleteTask));
  });
  container.querySelectorAll("[data-dash-toggle-habit]").forEach((btn) => {
    btn.addEventListener("click", () => actions.toggleHabitQuick(btn.dataset.dashToggleHabit, today));
  });
  container.querySelectorAll("[data-dash-focus-task]").forEach((btn) => {
    btn.addEventListener("click", () => {
      actions.setFocusTask(btn.dataset.dashFocusTask);
      navigate("focus");
    });
  });
  container.querySelectorAll("[data-claim-quest]").forEach((btn) => {
    btn.addEventListener("click", () => actions.claimQuest(btn.dataset.claimQuest));
  });

  container.querySelector("#dash-customize")?.addEventListener("click", () => {
    const labels = {
      kpis: "Player Identity Band",
      today_plan: "Capacity & Timeline Rail",
      upcoming_deadlines: "Deadlines Rail",
      active_tasks: "Daily Quests (Tasks)",
      habits_today: "Daily Quests (Habits)",
      rpg_card: "Daily Challenges",
      weekly_progress: "Weekly Ledger Chart",
      focus_quick: "Focus Engine Readout"
    };
    const list = state.settings.dashboardWidgets || DEFAULT_DASHBOARD_WIDGETS;
    openModal({
      title: "Configure Dashboard Layout",
      bodyHTML: `<div class="stack" style="gap:2px">${list.map((w) => `
        <label class="switch-row">
          <span class="text-sm">${labels[w.id] || w.id}</span>
          <input type="checkbox" data-widget-id="${w.id}" ${w.visible !== false ? "checked" : ""} />
        </label>
      `).join("")}</div>`,
      confirmText: "Save Layout",
      onConfirm: (dlg) => {
        ctx.store.update((s) => {
          s.settings.dashboardWidgets = list.map((w) => ({
            ...w,
            visible: Boolean(dlg.querySelector(`[data-widget-id="${w.id}"]`)?.checked)
          }));
        });
      }
    });
  });
}
