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

function getStatusMessage({ dailyPct, currentStreak, remainingQuests }) {
  if (dailyPct === 100 && currentStreak > 0) return "All daily objectives cleared. Keep your momentum locked in.";
  if (dailyPct >= 60) return `Strong progress today. ${remainingQuests} item(s) left to finish clean.`;
  if (currentStreak >= 7) return `${currentStreak}-day active streak. Protect it with one focused block.`;
  if (remainingQuests > 0) return `${remainingQuests} active quest(s) waiting. Start with the highest-leverage win.`;
  return "Fresh slate. Add a habit or quest to start building XP today.";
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

  // Core computed metrics from REAL state
  const activeTasks = state.tasks.filter((t) => !t.archived && t.status !== "done");
  const doneTasksTotal = state.tasks.filter((t) => t.status === "done").length;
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

  const dueHabitsToday = state.habits.filter((h) => !h.paused && isHabitDueOnDate(h, today));
  const doneHabitsToday = dueHabitsToday.filter((h) => getHabitProgressOnDate(h, today).completed);
  const maxCurrentStreak = state.habits.reduce((m, h) => Math.max(m, calculateHabitStreaks(h, today).current), 0);
  const longestStreak = state.habits.reduce((m, h) => Math.max(m, calculateHabitStreaks(h, today).best), 0);

  const totalCompletedQuests = doneTasksTotal + state.habits.reduce((s, h) => s + (h.completedDates || []).length, 0) + state.sessions.filter((x) => x.done).length;

  // Weekly consistency (real habit + task activity over last 7 days)
  const heatmap64 = buildHeatmapData(state.habits, 64, today);
  const last7Days = heatmap64.slice(-7);
  const weeklyConsistency = last7Days.length
    ? Math.round((last7Days.reduce((s, d) => s + d.ratio, 0) / last7Days.length) * 100)
    : 0;

  const focusTodayMin = state.focusHistory
    .filter((f) => f.date === today)
    .reduce((sum, f) => sum + (Number(f.actualMin) || 0), 0);

  const focusMinCfg = Number(state.settings.focusMinutes) || 25;
  const focusXpPreview = Math.max(1, Math.floor(focusMinCfg / 10)) * xpCfg.focusPer10Min;

  const levelInfo = getLevelInfo(state.rpg.xp);
  const todayXp = getDailyXpEarned(state.rpg, today);
  const dailyQuests = ensureActiveQuests(state, today).filter((q) => q.type === "daily");

  // Overall daily completion %
  const totalTodayItems = dueHabitsToday.length + todaySessions.length;
  const doneTodayItems = doneHabitsToday.length + todaySessions.filter((s) => s.done).length;
  const dailyPct = totalTodayItems > 0
    ? Math.round((doneTodayItems / totalTodayItems) * 100)
    : (doneTodayTasks.length > 0 ? 100 : 0);

  const remainingQuests = Math.max(0, totalTodayItems - doneTodayItems) + (totalTodayItems === 0 ? activeTasks.length : 0);

  // SVG daily ring math
  const r = 40;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - dailyPct / 100);

  // Weekly trend bars (last 7 days)
  const weekBars = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDaysISO(today, -i);
    const ses = state.sessions.filter((s) => s.date === d);
    const planned = ses.reduce((sum, x) => sum + (Number(x.hours) || 0), 0);
    const done = ses.filter((x) => x.done).reduce((sum, x) => sum + (Number(x.hours) || 0), 0);
    const focusH = state.focusHistory.filter((f) => f.date === d).reduce((sum, f) => sum + (Number(f.actualMin) || 0), 0) / 60;
    weekBars.push({ date: d, planned, done: Math.max(done, focusH) });
  }
  const maxBarHrs = Math.max(1, ...weekBars.map((x) => Math.max(x.planned, x.done)));

  // Skill preview (check prerequisite lock state)
  const skillMap = new Map(state.skills.map((s) => [s.id, s]));
  const previewSkills = state.skills.slice(0, 4).map((sk) => {
    const info = getSkillLevelInfo(sk.xp);
    const unlocked = (sk.prerequisites || []).every((pid) => {
      const pre = skillMap.get(pid);
      return !pre || getSkillLevelInfo(pre.xp).level >= 2;
    });
    return { ...sk, info, unlocked };
  });

  // Upcoming deadlines
  const deadlines = activeTasks
    .filter((t) => t.dueDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 4);

  const greeting = getGreeting(lang);
  const statusMsg = getStatusMessage({ dailyPct, currentStreak: maxCurrentStreak, remainingQuests });
  const appName = state.settings.appName || "Momentum";

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>${greeting}</h1>
        <p>${formatDisplayDate(today, calMode, lang)} — ${escapeHTML(statusMsg)}</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-ghost btn-sm" id="dash-customize">${icon("settings", 14)} Widgets</button>
        <button type="button" class="btn btn-secondary btn-sm" id="dash-build-plan">${icon("sparkles", 14)} Smart Plan</button>
        <button type="button" class="btn btn-primary btn-sm" id="dash-new-task">${icon("plus", 14)} New Quest</button>
      </div>
    </div>

    <!-- Hero Centerpiece: Player Status Card + Daily Completion Ring -->
    ${hasWidget("kpis") ? `
      <section class="hero-grid">
        <div class="player-card">
          <div class="player-top">
            <div class="player-identity">
              <div class="player-emblem">
                <span class="player-emblem-lv">${levelInfo.level}</span>
                <span class="player-emblem-lbl">LVL</span>
              </div>
              <div>
                <div class="player-name">${escapeHTML(appName)} · ${escapeHTML(levelInfo.title)}</div>
                <div class="player-role">${levelInfo.intoLevel} / ${levelInfo.needed} XP to Level ${levelInfo.level + 1}</div>
              </div>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-nav="rpg">${icon("trophy", 14)} RPG Profile</button>
          </div>

          <div>
            <div class="row-between text-xs mb-1">
              <span class="text-secondary">Experience Progress</span>
              <span class="text-accent fw-600 tabular">${levelInfo.pct}% · +${todayXp} XP today</span>
            </div>
            <div class="progress-bar lg">
              <div class="progress-fill" style="width:${levelInfo.pct}%"></div>
            </div>
          </div>

          <div class="player-stats-row">
            <div class="player-stat">
              <span class="player-stat-label">Total XP</span>
              <span class="player-stat-val text-accent">${levelInfo.xp.toLocaleString()}</span>
            </div>
            <div class="player-stat">
              <span class="player-stat-label">Current Streak</span>
              <span class="player-stat-val">${maxCurrentStreak}d</span>
            </div>
            <div class="player-stat">
              <span class="player-stat-label">Longest Streak</span>
              <span class="player-stat-val">${longestStreak}d</span>
            </div>
            <div class="player-stat">
              <span class="player-stat-label">Capacity Left</span>
              <span class="player-stat-val text-cyan">${formatHours(remainingCapHours)}</span>
            </div>
          </div>
        </div>

        <div class="daily-ring-card">
          <div class="ring-wrap">
            <svg class="ring-svg" viewBox="0 0 96 96" aria-hidden="true">
              <circle class="ring-track" cx="48" cy="48" r="${r}"></circle>
              <circle class="ring-value" cx="48" cy="48" r="${r}" stroke-dasharray="${circ}" stroke-dashoffset="${dashOffset}"></circle>
            </svg>
            <div class="ring-center">
              <span class="ring-pct">${dailyPct}%</span>
              <span class="ring-sub">Today</span>
            </div>
          </div>
          <div class="stack" style="gap:6px;min-width:0">
            <h3>Daily Completion</h3>
            <p class="text-xs text-secondary">${doneHabitsToday.length}/${dueHabitsToday.length} habits · ${todaySessions.filter((s) => s.done).length}/${todaySessions.length} sessions</p>
            <p class="text-xs text-muted">${formatMinutes(focusTodayMin)} focused · ${doneTodayTasks.length} task(s) closed</p>
            <div class="row mt-1">
              <button type="button" class="btn btn-secondary btn-sm" data-nav="focus">${icon("play", 12)} Start Focus</button>
            </div>
          </div>
        </div>
      </section>

      <!-- Progress Overview (4 compact stat cards) -->
      <section class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Today's Completion</span>
            <span class="kpi-icon-well lime">${icon("target", 14)}</span>
          </div>
          <div class="kpi-value">${dailyPct}%</div>
          <div class="kpi-sub">${doneTodayItems} of ${totalTodayItems || 0} scheduled</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Weekly Consistency</span>
            <span class="kpi-icon-well cyan">${icon("chart", 14)}</span>
          </div>
          <div class="kpi-value">${weeklyConsistency}%</div>
          <div class="kpi-sub">7-day habit adherence</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Total Completed</span>
            <span class="kpi-icon-well">${icon("check-square", 14)}</span>
          </div>
          <div class="kpi-value">${totalCompletedQuests}</div>
          <div class="kpi-sub">${doneTasksTotal} tasks · ${state.sessions.filter((s) => s.done).length} sessions</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span class="kpi-label">Current Streak</span>
            <span class="kpi-icon-well lime">${icon("flame", 14)}</span>
          </div>
          <div class="kpi-value">${maxCurrentStreak}d</div>
          <div class="kpi-sub">Longest: ${longestStreak} days</div>
        </div>
      </section>
    ` : ""}

    <!-- Main Dashboard Bento Grid -->
    <div class="grid grid-asymmetric">
      <div class="stack">
        <!-- Daily Quests (Habits + Priority Tasks) -->
        ${hasWidget("habits_today") || hasWidget("active_tasks") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("check-square", 16)} Daily Quests</div>
              <div class="row">
                <button type="button" class="btn btn-ghost btn-sm" data-nav="habits">Habits</button>
                <button type="button" class="btn btn-ghost btn-sm" data-nav="tasks">All Tasks</button>
              </div>
            </div>

            ${(dueHabitsToday.length === 0 && activeTasks.length === 0) ? renderEmptyState({
              iconName: "sparkles",
              title: "No daily quests yet",
              description: "Add a habit or task with an estimated duration to start tracking progress and earning XP.",
              actionLabel: "Add First Quest",
              actionAttr: 'id="dash-empty-quest"'
            }) : `
              <div class="stack" style="gap:8px">
                ${dueHabitsToday.slice(0, 5).map((h) => {
                  const prog = getHabitProgressOnDate(h, today);
                  const streak = calculateHabitStreaks(h, today);
                  const bonus = Math.min(xpCfg.habitStreakBonusCap, Math.max(0, streak.current) * xpCfg.habitStreakBonusPerDay);
                  return `
                    <div class="list-row ${prog.completed ? "done" : ""}">
                      <div class="row-main" style="align-items:center">
                        <button type="button" class="habit-day-btn ${prog.completed ? "done" : prog.ratio > 0 ? "partial" : ""}" data-dash-toggle-habit="${escapeHTML(h.id)}" aria-label="Toggle habit">${icon("check", 13)}</button>
                        <div style="min-width:0;flex:1">
                          <div class="row-title truncate">${escapeHTML(h.title)}</div>
                          <div class="row-meta">
                            <span class="badge">${escapeHTML(h.category)}</span>
                            ${h.type !== "binary" ? `<span class="badge badge-info">${prog.value}/${prog.target} ${escapeHTML(h.unit)}</span>` : ""}
                            <span>${icon("flame", 11)} ${streak.current}${streak.unit || "d"}</span>
                          </div>
                        </div>
                      </div>
                      <span class="xp-chip">+${xpCfg.habitComplete + bonus} XP</span>
                    </div>
                  `;
                }).join("")}

                ${[...activeTasks]
                  .sort((a, b) => (b.priority - a.priority) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
                  .slice(0, 4)
                  .map((t) => {
                    const pm = PRIORITY_META[t.priority] || PRIORITY_META[2];
                    const mult = xpCfg.taskPriorityMultiplier?.[t.priority] || 1;
                    const xp = Math.round(xpCfg.taskCompleteBase * mult);
                    const diff = t.dueDate ? diffDaysISO(today, t.dueDate) : null;
                    return `
                      <div class="list-row">
                        <div class="row-main" style="align-items:center">
                          <input type="checkbox" data-dash-complete-task="${escapeHTML(t.id)}" aria-label="Complete quest" />
                          <div style="min-width:0;flex:1">
                            <div class="row-title truncate">${escapeHTML(t.title)}</div>
                            <div class="row-meta">
                              <span class="badge" style="color:${pm.color}">${pm.short}</span>
                              <span class="badge">${escapeHTML(t.category)}</span>
                              <span>${formatHours(t.estimatedHours)}</span>
                              ${diff !== null ? `<span class="${diff < 0 ? "text-danger fw-600" : diff === 0 ? "text-warning fw-600" : ""}">${formatRelativeDays(diff, lang)}</span>` : ""}
                            </div>
                          </div>
                        </div>
                        <span class="xp-chip">+${xp} XP</span>
                      </div>
                    `;
                  }).join("")}
              </div>
            `}
          </section>
        ` : ""}

        <!-- GitHub-Style Activity Heatmap -->
        <section class="card">
          <div class="card-header">
            <div class="card-title">${icon("flame", 16)} Activity Heatmap</div>
            <div class="heatmap-legend">
              <span>Less</span>
              <span class="heatmap-swatch"></span>
              <span class="heatmap-swatch lv1"></span>
              <span class="heatmap-swatch lv2"></span>
              <span class="heatmap-swatch lv3"></span>
              <span class="heatmap-swatch lv4"></span>
              <span>More</span>
            </div>
          </div>
          <div class="heatmap-grid wide">
            ${heatmap64.map((cell) => {
              const lv = cell.ratio === 0 ? "" : cell.ratio < 0.34 ? "lv1" : cell.ratio < 0.67 ? "lv2" : cell.ratio < 1 ? "lv3" : "lv4";
              return `<div class="heatmap-cell ${lv}" title="${cell.date}: ${cell.completed}/${cell.total} habits completed"></div>`;
            }).join("")}
          </div>
        </section>

        <!-- Weekly Progress Trend -->
        ${hasWidget("weekly_progress") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("chart", 16)} Weekly Trend</div>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="analytics">Full Analytics</button>
            </div>
            <div class="bar-chart">
              ${weekBars.map((w) => `
                <div class="bar-col" title="${w.date}: ${formatHours(w.done)} active / ${formatHours(w.planned)} planned">
                  <div class="bar-pair">
                    <div class="bar planned" style="height:${w.planned > 0 ? Math.max(6, Math.round((w.planned / maxBarHrs) * 100)) : 2}%"></div>
                    <div class="bar done" style="height:${w.done > 0 ? Math.max(6, Math.round((w.done / maxBarHrs) * 100)) : 2}%"></div>
                  </div>
                  <span class="bar-label">${w.date.slice(8)}</span>
                </div>
              `).join("")}
            </div>
            <div class="row-between text-xs text-muted">
              <div class="row">
                <span class="badge badge-info">Planned</span>
                <span class="badge badge-accent">Completed</span>
              </div>
              <span class="tabular">7-day active: ${formatHours(weekBars.reduce((s, w) => s + w.done, 0))}</span>
            </div>
          </section>
        ` : ""}
      </div>

      <div class="stack">
        <!-- Focus Timer Quick Widget -->
        ${hasWidget("focus_quick") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("timer", 16)} Focus Timer</div>
              <span class="xp-chip">+${focusXpPreview} XP</span>
            </div>
            <div class="row-between" style="padding:8px 0">
              <div>
                <div style="font-family:var(--font-display);font-size:2.2rem;font-weight:700;letter-spacing:-0.04em;line-height:1" class="tabular">${String(focusMinCfg).padStart(2, "0")}:00</div>
                <div class="text-xs text-muted mt-1">Pomodoro · ${formatMinutes(focusTodayMin)} logged today</div>
              </div>
              <button type="button" class="btn btn-primary" data-nav="focus">${icon("play", 14)} Launch</button>
            </div>
          </section>
        ` : ""}

        <!-- Today's Scheduled Sessions -->
        ${hasWidget("today_plan") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("calendar", 16)} Today's Schedule</div>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="planner">Planner</button>
            </div>
            ${todaySessions.length === 0 ? `<p class="text-sm text-muted">No sessions scheduled today. Run Smart Plan to allocate your available hours automatically.</p>` : `
              <div class="stack" style="gap:7px">
                ${todaySessions.slice(0, 5).map((s) => `
                  <div class="list-row ${s.done ? "done" : ""}">
                    <div class="row-main" style="align-items:center">
                      <input type="checkbox" ${s.done ? "checked" : ""} data-dash-toggle-session="${escapeHTML(s.id)}" aria-label="Toggle session" />
                      <div style="min-width:0">
                        <div class="row-title truncate">${escapeHTML(s.title)}</div>
                        <div class="row-meta">
                          ${s.startTime ? `<span>${escapeHTML(s.startTime)}–${escapeHTML(s.endTime)}</span>` : ""}
                          <span class="badge">${formatHours(s.hours)}</span>
                          ${s.locked ? `<span class="badge badge-info">${icon("lock", 10)} Locked</span>` : ""}
                        </div>
                      </div>
                    </div>
                  </div>
                `).join("")}
              </div>
            `}
          </section>
        ` : ""}

        <!-- Skill Tree Preview -->
        <section class="card">
          <div class="card-header">
            <div class="card-title">${icon("book", 16)} Skill Tree</div>
            <button type="button" class="btn btn-ghost btn-sm" data-nav="skills">Open Tree</button>
          </div>
          ${previewSkills.length === 0 ? `<p class="text-sm text-muted">Create custom skills to visualize progression paths and earn skill-specific XP.</p>` : `
            <div class="stack" style="gap:8px">
              ${previewSkills.map((sk) => `
                <div class="skill-card ${sk.unlocked ? "" : "locked"}">
                  <div class="row-between">
                    <div class="row" style="min-width:0">
                      ${sk.unlocked ? icon("sparkles", 13, "text-cyan") : icon("lock", 13, "text-muted")}
                      <strong class="text-sm truncate">${escapeHTML(sk.name)}</strong>
                    </div>
                    <span class="badge badge-info">Lv. ${sk.info.level}/${sk.targetLevel}</span>
                  </div>
                  <div class="progress-bar">
                    <div class="progress-fill cyan" style="width:${sk.info.pct}%"></div>
                  </div>
                </div>
              `).join("")}
            </div>
          `}
        </section>

        <!-- Daily Challenges / RPG Quests -->
        ${hasWidget("rpg_card") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("trophy", 16)} Daily Challenges</div>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="rpg">All</button>
            </div>
            <div class="stack" style="gap:9px">
              ${dailyQuests.map((q) => {
                const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
                const ready = q.progress >= q.target && !q.claimed;
                return `
                  <div>
                    <div class="row-between text-xs mb-1">
                      <span class="text-secondary">${escapeHTML(q.title)}</span>
                      ${ready
                        ? `<button type="button" class="btn btn-primary btn-sm" data-claim-quest="${escapeHTML(q.id)}">Claim +${q.rewardXp}</button>`
                        : `<span class="text-muted tabular">${Math.min(q.progress, q.target)}/${q.target}</span>`}
                    </div>
                    <div class="progress-bar"><div class="progress-fill ${q.progress >= q.target ? "success" : ""}" style="width:${pct}%"></div></div>
                  </div>
                `;
              }).join("")}
            </div>
          </section>
        ` : ""}

        <!-- Upcoming Deadlines -->
        ${hasWidget("upcoming_deadlines") && deadlines.length ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("calendar", 16)} Upcoming Deadlines</div>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="calendar">Calendar</button>
            </div>
            <div class="stack" style="gap:7px">
              ${deadlines.map((t) => {
                const diff = diffDaysISO(today, t.dueDate);
                return `
                  <div class="list-row">
                    <div style="min-width:0">
                      <div class="row-title truncate">${escapeHTML(t.title)}</div>
                      <div class="row-meta">${formatDisplayDate(t.dueDate, calMode, lang)} · ${formatHours(t.estimatedHours)}</div>
                    </div>
                    <span class="badge ${diff < 0 ? "badge-danger" : diff <= 2 ? "badge-warning" : "badge-info"}">${formatRelativeDays(diff, lang)}</span>
                  </div>
                `;
              }).join("")}
            </div>
          </section>
        ` : ""}
      </div>
    </div>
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
  container.querySelectorAll("[data-dash-complete-task]").forEach((cb) => {
    cb.addEventListener("change", () => actions.completeTask(cb.dataset.dashCompleteTask));
  });
  container.querySelectorAll("[data-dash-toggle-habit]").forEach((btn) => {
    btn.addEventListener("click", () => actions.toggleHabitQuick(btn.dataset.dashToggleHabit, today));
  });
  container.querySelectorAll("[data-claim-quest]").forEach((btn) => {
    btn.addEventListener("click", () => actions.claimQuest(btn.dataset.claimQuest));
  });

  container.querySelector("#dash-customize")?.addEventListener("click", () => {
    const labels = {
      kpis: "Player Status & KPIs",
      today_plan: "Today's Schedule",
      upcoming_deadlines: "Upcoming Deadlines",
      active_tasks: "Daily Quests (Tasks)",
      habits_today: "Daily Quests (Habits)",
      rpg_card: "Daily Challenges",
      weekly_progress: "Weekly Trend Chart",
      focus_quick: "Focus Timer Widget"
    };
    const list = state.settings.dashboardWidgets || DEFAULT_DASHBOARD_WIDGETS;
    openModal({
      title: "Customize Dashboard Widgets",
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
