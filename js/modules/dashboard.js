import { toISODate, diffDaysISO, addDaysISO, formatDisplayDate, getWeekday } from "../utils/date.js";
import { escapeHTML, formatHours, formatMinutes, formatRelativeDays } from "../utils/format.js";
import { icon, renderEmptyState, openModal } from "../utils/dom.js";
import { PRIORITY_META, DEFAULT_DASHBOARD_WIDGETS } from "../core/constants.js";
import { getAvailableUnitsForDate } from "../engine/planner.js";
import { getHabitProgressOnDate, calculateHabitStreaks, isHabitDueOnDate } from "../engine/habits.js";
import { getLevelInfo, getDailyXpEarned, ensureActiveQuests } from "../engine/rpg.js";

export function render(container, ctx) {
  const { state, navigate, actions } = ctx;
  const today = toISODate();
  const lang = state.settings.language || "en";
  const calMode = state.settings.calendar || "gregorian";

  const widgets = (state.settings.dashboardWidgets || DEFAULT_DASHBOARD_WIDGETS)
    .filter((w) => w.visible !== false)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const activeTasks = state.tasks.filter((t) => !t.archived && t.status !== "done");
  const doneTodayTasks = state.tasks.filter((t) => t.status === "done" && (t.completedAt || "").slice(0, 10) === today);
  const deadlines = activeTasks
    .filter((t) => t.dueDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const todaySessions = state.sessions.filter((s) => s.date === today);
  const todayPlannedHours = todaySessions.reduce((s, x) => s + (Number(x.hours) || 0), 0);
  const todayDoneHours = todaySessions.filter((x) => x.done).reduce((s, x) => s + (Number(x.hours) || 0), 0);
  const dailyCapUnits = getAvailableUnitsForDate({
    dateISO: today,
    dailyCapacity: state.dailyCapacity,
    weekdayCapacity: state.weekdayCapacity,
    events: state.events
  });
  const dailyCapHours = dailyCapUnits / 2;
  const remainingCapHours = Math.max(0, Math.round((dailyCapHours - todayPlannedHours) * 10) / 10);

  const dueHabitsToday = state.habits.filter((h) => !h.paused && isHabitDueOnDate(h, today));
  const doneHabitsToday = dueHabitsToday.filter((h) => getHabitProgressOnDate(h, today).completed);
  const bestStreak = state.habits.reduce((m, h) => Math.max(m, calculateHabitStreaks(h, today).best), 0);

  const focusTodayMin = state.focusHistory
    .filter((f) => f.date === today)
    .reduce((sum, f) => sum + (Number(f.actualMin) || 0), 0);

  const levelInfo = getLevelInfo(state.rpg.xp);
  const todayXp = getDailyXpEarned(state.rpg, today);
  const quests = ensureActiveQuests(state, today).filter((q) => q.type === "daily");

  // Weekly progress bars (last 7 days)
  const weekDays = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDaysISO(today, -i);
    const ses = state.sessions.filter((s) => s.date === d);
    const planned = ses.reduce((sum, x) => sum + (Number(x.hours) || 0), 0);
    const done = ses.filter((x) => x.done).reduce((sum, x) => sum + (Number(x.hours) || 0), 0);
    weekDays.push({ date: d, label: d.slice(8), planned, done });
  }
  const maxWeekHrs = Math.max(1, ...weekDays.map((x) => Math.max(x.planned, x.done)));

  const hasWidget = (id) => widgets.some((w) => w.id === id);

  const dailyProgressScore = (() => {
    const parts = [];
    if (todaySessions.length) parts.push(todaySessions.filter((s) => s.done).length / todaySessions.length);
    if (dueHabitsToday.length) parts.push(doneHabitsToday.length / dueHabitsToday.length);
    if (parts.length === 0) return doneTodayTasks.length > 0 ? 100 : 0;
    return Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100);
  })();

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Today's Overview</h1>
        <p>${formatDisplayDate(today, calMode, lang)} • ${dailyProgressScore}% daily progress • ${formatHours(remainingCapHours)} capacity left</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-ghost btn-sm" id="dash-customize">${icon("settings", 14)} Customize</button>
        <button type="button" class="btn btn-secondary btn-sm" id="dash-build-plan">${icon("sparkles", 14)} Auto-Plan</button>
        <button type="button" class="btn btn-primary btn-sm" id="dash-new-task">${icon("plus", 14)} Add Task</button>
      </div>
    </div>

    ${hasWidget("kpis") ? `
      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label"><span>Daily Progress</span>${icon("target", 14)}</div>
          <div class="kpi-value">${dailyProgressScore}%</div>
          <div class="progress-bar"><div class="progress-fill" style="width:${dailyProgressScore}%"></div></div>
          <div class="kpi-sub">${doneTodayTasks.length} task(s) finished today</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Remaining Capacity</span>${icon("calendar", 14)}</div>
          <div class="kpi-value">${formatHours(remainingCapHours)}</div>
          <div class="kpi-sub">${formatHours(todayPlannedHours)} planned of ${formatHours(dailyCapHours)}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Habits Today</span>${icon("repeat", 14)}</div>
          <div class="kpi-value">${doneHabitsToday.length}/${dueHabitsToday.length}</div>
          <div class="progress-bar"><div class="progress-fill success" style="width:${dueHabitsToday.length ? Math.round((doneHabitsToday.length / dueHabitsToday.length) * 100) : 0}%"></div></div>
          <div class="kpi-sub">Best streak: ${bestStreak}d</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Focus Time</span>${icon("timer", 14)}</div>
          <div class="kpi-value">${formatMinutes(focusTodayMin)}</div>
          <div class="kpi-sub">${state.focusHistory.filter((f) => f.date === today).length} session(s) today</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label"><span>Level ${levelInfo.level} · ${levelInfo.title}</span>${icon("trophy", 14)}</div>
          <div class="kpi-value">${levelInfo.xp} <span class="text-sm text-muted">XP</span></div>
          <div class="progress-bar"><div class="progress-fill" style="width:${levelInfo.pct}%"></div></div>
          <div class="kpi-sub">+${todayXp} XP earned today</div>
        </div>
      </div>
    ` : ""}

    <div class="grid grid-asymmetric">
      <div class="stack">
        ${hasWidget("today_plan") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("sparkles", 16)} Today's Schedule</div>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="planner">Open Planner</button>
            </div>
            ${todaySessions.length === 0 ? renderEmptyState({
              iconName: "calendar",
              title: "No sessions scheduled today",
              description: "Run the Smart Planner to turn your tasks and deadlines into a conflict-free daily schedule.",
              actionLabel: "Build Smart Plan",
              actionAttr: 'id="dash-empty-plan"'
            }) : `
              <div class="stack" style="gap:7px">
                ${todaySessions.map((s) => `
                  <div class="list-row ${s.done ? "done" : ""}">
                    <div class="row-main">
                      <input type="checkbox" ${s.done ? "checked" : ""} data-dash-toggle-session="${escapeHTML(s.id)}" aria-label="Toggle session" />
                      <div>
                        <div class="row-title">${escapeHTML(s.title)}</div>
                        <div class="row-meta">
                          ${s.startTime ? `<span>${escapeHTML(s.startTime)}–${escapeHTML(s.endTime)}</span>` : ""}
                          <span class="badge">${formatHours(s.hours)}</span>
                          ${s.locked ? `<span class="badge badge-accent">${icon("lock", 11)} Locked</span>` : ""}
                          ${s.overCapacity ? `<span class="badge badge-warning">Over capacity</span>` : ""}
                        </div>
                      </div>
                    </div>
                    <button type="button" class="btn btn-ghost btn-sm" data-dash-focus-task="${escapeHTML(s.taskId || "")}" title="Focus on this session">${icon("play", 13)}</button>
                  </div>
                `).join("")}
              </div>
              <div class="row-between text-xs text-muted mt-1">
                <span>${formatHours(todayDoneHours)} / ${formatHours(todayPlannedHours)} completed</span>
                <span>${todaySessions.filter((s) => s.done).length}/${todaySessions.length} sessions</span>
              </div>
            `}
          </section>
        ` : ""}

        ${hasWidget("active_tasks") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("check-square", 16)} Priority Tasks</div>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="tasks">View All (${activeTasks.length})</button>
            </div>
            ${activeTasks.length === 0 ? renderEmptyState({
              iconName: "check-square",
              title: "All caught up",
              description: "Create tasks with deadlines, priorities, and estimated hours to plan your day."
            }) : `
              <div class="stack" style="gap:7px">
                ${[...activeTasks]
                  .sort((a, b) => (b.priority - a.priority) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999"))
                  .slice(0, 6)
                  .map((t) => {
                    const pm = PRIORITY_META[t.priority] || PRIORITY_META[2];
                    const diff = t.dueDate ? diffDaysISO(today, t.dueDate) : null;
                    return `
                      <div class="list-row">
                        <div class="row-main">
                          <span class="priority-bar" style="background:${pm.color}"></span>
                          <input type="checkbox" data-dash-complete-task="${escapeHTML(t.id)}" aria-label="Complete task" />
                          <div style="min-width:0">
                            <div class="row-title truncate">${escapeHTML(t.title)}</div>
                            <div class="row-meta">
                              <span class="badge">${pm.short}</span>
                              <span>${escapeHTML(t.category)}</span>
                              <span>${formatHours(t.estimatedHours)}</span>
                              ${diff !== null ? `<span class="${diff < 0 ? "text-danger fw-600" : diff === 0 ? "text-warning fw-600" : ""}">${formatRelativeDays(diff, lang)}</span>` : ""}
                            </div>
                          </div>
                        </div>
                      </div>
                    `;
                  }).join("")}
              </div>
            `}
          </section>
        ` : ""}

        ${hasWidget("weekly_progress") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("chart", 16)} Weekly Progress</div>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="analytics">Full Analytics</button>
            </div>
            <div class="bar-chart">
              ${weekDays.map((w) => `
                <div class="bar-col" title="${w.date}: ${formatHours(w.done)} done / ${formatHours(w.planned)} planned">
                  <div class="bar-pair">
                    <div class="bar planned" style="height:${Math.max(4, Math.round((w.planned / maxWeekHrs) * 100))}%"></div>
                    <div class="bar done" style="height:${w.done > 0 ? Math.max(6, Math.round((w.done / maxWeekHrs) * 100)) : 2}%"></div>
                  </div>
                  <span class="bar-label">${w.date.slice(8)}</span>
                </div>
              `).join("")}
            </div>
            <div class="row text-xs text-muted">
              <span class="badge badge-info">Planned</span>
              <span class="badge badge-accent">Completed</span>
              <span style="margin-inline-start:auto">7-day total: ${formatHours(weekDays.reduce((s, w) => s + w.done, 0))}</span>
            </div>
          </section>
        ` : ""}
      </div>

      <div class="stack">
        ${hasWidget("habits_today") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("repeat", 16)} Habits Today</div>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="habits">Manage</button>
            </div>
            ${dueHabitsToday.length === 0 ? renderEmptyState({
              iconName: "repeat",
              title: "No active habits today",
              description: "Build daily, weekly, or quantity-based habits to earn streak bonuses."
            }) : `
              <div class="stack" style="gap:7px">
                ${dueHabitsToday.slice(0, 7).map((h) => {
                  const prog = getHabitProgressOnDate(h, today);
                  const streak = calculateHabitStreaks(h, today);
                  return `
                    <div class="list-row ${prog.completed ? "done" : ""}">
                      <div class="row-main" style="align-items:center">
                        <button type="button" class="habit-day-btn ${prog.completed ? "done" : prog.ratio > 0 ? "partial" : ""}" data-dash-toggle-habit="${escapeHTML(h.id)}" aria-label="Toggle habit">${icon("check", 13)}</button>
                        <div style="min-width:0">
                          <div class="row-title truncate">${escapeHTML(h.title)}</div>
                          <div class="row-meta">
                            ${h.type !== "binary" ? `<span>${prog.value}/${prog.target} ${escapeHTML(h.unit)}</span>` : ""}
                            <span>${icon("flame", 11)} ${streak.current}${streak.unit || "d"}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  `;
                }).join("")}
              </div>
            `}
          </section>
        ` : ""}

        ${hasWidget("upcoming_deadlines") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("calendar", 16)} Upcoming Deadlines</div>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="calendar">Calendar</button>
            </div>
            ${deadlines.length === 0 ? `<p class="text-muted text-sm">No dated deadlines yet.</p>` : `
              <div class="stack" style="gap:7px">
                ${deadlines.slice(0, 5).map((t) => {
                  const diff = diffDaysISO(today, t.dueDate);
                  return `
                    <div class="list-row">
                      <div style="min-width:0">
                        <div class="row-title truncate">${escapeHTML(t.title)}</div>
                        <div class="row-meta">
                          <span>${formatDisplayDate(t.dueDate, calMode, lang)}</span>
                          <span>${formatHours(t.estimatedHours)}</span>
                        </div>
                      </div>
                      <span class="badge ${diff < 0 ? "badge-danger" : diff <= 2 ? "badge-warning" : "badge-info"}">${formatRelativeDays(diff, lang)}</span>
                    </div>
                  `;
                }).join("")}
              </div>
            `}
          </section>
        ` : ""}

        ${hasWidget("rpg_card") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("trophy", 16)} Daily Quests</div>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="rpg">RPG Hub</button>
            </div>
            <div class="stack" style="gap:8px">
              ${quests.map((q) => {
                const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
                const ready = q.progress >= q.target && !q.claimed;
                return `
                  <div>
                    <div class="row-between text-sm mb-1">
                      <span>${escapeHTML(q.title)}</span>
                      ${ready
                        ? `<button type="button" class="btn btn-primary btn-sm" data-claim-quest="${escapeHTML(q.id)}">Claim +${q.rewardXp} XP</button>`
                        : `<span class="text-muted text-xs tabular">${Math.min(q.progress, q.target)}/${q.target} ${q.claimed ? "· Claimed" : `· +${q.rewardXp} XP`}</span>`}
                    </div>
                    <div class="progress-bar"><div class="progress-fill ${q.progress >= q.target ? "success" : ""}" style="width:${pct}%"></div></div>
                  </div>
                `;
              }).join("")}
            </div>
          </section>
        ` : ""}

        ${hasWidget("focus_quick") ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("timer", 16)} Quick Focus</div>
              <button type="button" class="btn btn-primary btn-sm" data-nav="focus">${icon("play", 13)} Launch Timer</button>
            </div>
            <p class="text-sm text-secondary">Default Pomodoro: <strong>${state.settings.focusMinutes}m</strong> focus / <strong>${state.settings.shortBreakMinutes}m</strong> break. Today's focus: <strong>${formatMinutes(focusTodayMin)}</strong>.</p>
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
  container.querySelector("#dash-build-plan")?.addEventListener("click", () => actions.runSmartPlanner());
  container.querySelector("#dash-empty-plan")?.addEventListener("click", () => actions.runSmartPlanner());

  container.querySelectorAll("[data-dash-toggle-session]").forEach((cb) => {
    cb.addEventListener("change", () => actions.toggleSession(cb.dataset.dashToggleSession));
  });

  container.querySelectorAll("[data-dash-complete-task]").forEach((cb) => {
    cb.addEventListener("change", () => actions.completeTask(cb.dataset.dashCompleteTask));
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
      kpis: "KPI Summary Strip",
      today_plan: "Today's Schedule",
      upcoming_deadlines: "Upcoming Deadlines",
      active_tasks: "Priority Tasks",
      habits_today: "Habits Today",
      rpg_card: "Daily Quests",
      weekly_progress: "Weekly Progress Chart",
      focus_quick: "Quick Focus Launcher"
    };
    const list = state.settings.dashboardWidgets || DEFAULT_DASHBOARD_WIDGETS;
    openModal({
      title: "Customize Dashboard Widgets",
      bodyHTML: `<div class="stack" style="gap:4px">${list.map((w) => `
        <label class="switch-row">
          <span>${labels[w.id] || w.id}</span>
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
