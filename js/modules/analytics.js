import { toISODate, addDaysISO } from "../utils/date.js";
import { escapeHTML, formatHours, formatMinutes } from "../utils/format.js";
import { icon, showToast } from "../utils/dom.js";
import { buildHeatmapData, calculateHabitSuccessRate } from "../engine/habits.js";
import { getSkillLevelInfo } from "../engine/rpg.js";
import { exportJSONBackup, exportTasksCSV, exportFocusCSV, exportHabitsCSV } from "../services/backup.js";

let periodDays = 7;

export function render(container, ctx) {
  const { state } = ctx;
  const today = toISODate();
  const startISO = addDaysISO(today, -(periodDays - 1));

  const tasksDoneInPeriod = state.tasks.filter((t) => t.status === "done" && (t.completedAt || "").slice(0, 10) >= startISO);
  const focusInPeriod = state.focusHistory.filter((f) => (f.date || "") >= startISO);
  const focusMinPeriod = focusInPeriod.reduce((s, f) => s + (Number(f.actualMin) || 0), 0);
  const sessionsInPeriod = state.sessions.filter((s) => s.date >= startISO && s.date <= today);
  const plannedHrsPeriod = sessionsInPeriod.reduce((s, x) => s + (Number(x.hours) || 0), 0);
  const actualSessionMin = sessionsInPeriod.reduce((s, x) => s + (Number(x.actualMinutes) || 0), 0);
  const activeHabits = state.habits.filter((h) => !h.paused);
  const habitRate = activeHabits.length
    ? Math.round(activeHabits.reduce((s, h) => s + calculateHabitSuccessRate(h, periodDays, today), 0) / activeHabits.length)
    : 0;

  // Daily chart series (up to 14 bars for readability)
  const chartDays = Math.min(14, periodDays);
  const series = [];
  for (let i = chartDays - 1; i >= 0; i--) {
    const d = addDaysISO(today, -i);
    const focusM = state.focusHistory.filter((f) => f.date === d).reduce((s, f) => s + (Number(f.actualMin) || 0), 0);
    const sesDoneH = state.sessions.filter((x) => x.date === d && x.done).reduce((s, x) => s + (Number(x.hours) || 0), 0);
    series.push({ date: d, focusH: focusM / 60, sesDoneH });
  }
  const maxBar = Math.max(1, ...series.map((x) => Math.max(x.focusH, x.sesDoneH)));

  // Historical comparison (previous period)
  const prevStart = addDaysISO(startISO, -periodDays);
  const prevEnd = addDaysISO(startISO, -1);
  const prevFocusMin = state.focusHistory.filter((f) => f.date >= prevStart && f.date <= prevEnd).reduce((s, f) => s + (Number(f.actualMin) || 0), 0);
  const focusDelta = focusMinPeriod - prevFocusMin;

  // Category distribution
  const catTotals = {};
  for (const t of state.tasks) {
    if (t.archived) continue;
    const key = t.category || "Other";
    catTotals[key] = (catTotals[key] || 0) + (Number(t.estimatedHours) || 0);
  }
  const maxCat = Math.max(1, ...Object.values(catTotals));

  // Productivity heatmap (focus + done sessions + habits)
  const heatmap = buildHeatmapData(state.habits, 84, today);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Analytics &amp; Reports</h1>
        <p>Insights computed directly from your local activity logs</p>
      </div>
      <div class="page-actions">
        <div class="tabs">
          ${[[1, "Day"], [7, "Week"], [30, "Month"], [365, "Year"]]
            .map(([d, lbl]) => `<button type="button" class="tab-btn ${periodDays === d ? "active" : ""}" data-ap="${d}">${lbl}</button>`).join("")}
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="an-exp-tasks">${icon("download", 13)} Tasks CSV</button>
        <button type="button" class="btn btn-secondary btn-sm" id="an-exp-focus">${icon("download", 13)} Focus CSV</button>
        <button type="button" class="btn btn-secondary btn-sm" id="an-exp-habits">${icon("download", 13)} Habits CSV</button>
        <button type="button" class="btn btn-primary btn-sm" id="an-exp-json">${icon("download", 13)} JSON</button>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label"><span>Focus Time</span>${icon("timer", 14)}</div>
        <div class="kpi-value">${formatMinutes(focusMinPeriod)}</div>
        <div class="kpi-sub ${focusDelta >= 0 ? "text-success" : "text-warning"}">${focusDelta >= 0 ? "+" : ""}${formatMinutes(Math.abs(focusDelta))} vs prior period</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Tasks Completed</span>${icon("check-square", 14)}</div>
        <div class="kpi-value">${tasksDoneInPeriod.length}</div>
        <div class="kpi-sub">${state.tasks.filter((t) => !t.archived && t.status !== "done").length} currently active</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Habit Success Rate</span>${icon("repeat", 14)}</div>
        <div class="kpi-value">${habitRate}%</div>
        <div class="progress-bar"><div class="progress-fill success" style="width:${habitRate}%"></div></div>
        <div class="kpi-sub">${activeHabits.length} active habit(s)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label"><span>Planned vs Actual</span>${icon("chart", 14)}</div>
        <div class="kpi-value">${formatHours(plannedHrsPeriod)}</div>
        <div class="kpi-sub">${formatMinutes(actualSessionMin)} tracked on sessions</div>
      </div>
    </div>

    <div class="grid grid-2">
      <section class="card">
        <div class="card-header">
          <div class="card-title">Study &amp; Focus Trend</div>
          <div class="row text-xs"><span class="badge badge-info">Sessions (h)</span><span class="badge badge-accent">Focus (h)</span></div>
        </div>
        <div class="bar-chart">
          ${series.map((s) => `
            <div class="bar-col" title="${s.date}: ${formatHours(s.sesDoneH)} sessions / ${formatHours(s.focusH)} focus">
              <div class="bar-pair">
                <div class="bar planned" style="height:${s.sesDoneH > 0 ? Math.max(6, Math.round((s.sesDoneH / maxBar) * 100)) : 2}%"></div>
                <div class="bar done" style="height:${s.focusH > 0 ? Math.max(6, Math.round((s.focusH / maxBar) * 100)) : 2}%"></div>
              </div>
              <span class="bar-label">${s.date.slice(8)}</span>
            </div>
          `).join("")}
        </div>
      </section>

      <section class="card">
        <div class="card-title">Task Workload by Category</div>
        ${Object.keys(catTotals).length === 0 ? `<p class="text-sm text-muted">No tasks yet.</p>` : `
          <div class="stack" style="gap:10px">
            ${Object.entries(catTotals).sort((a, b) => b[1] - a[1]).map(([cat, hrs]) => `
              <div>
                <div class="row-between text-sm mb-1"><span>${escapeHTML(cat)}</span><span class="text-muted tabular">${formatHours(hrs)}</span></div>
                <div class="progress-bar"><div class="progress-fill" style="width:${Math.round((hrs / maxCat) * 100)}%"></div></div>
              </div>
            `).join("")}
          </div>
        `}
      </section>

      <section class="card">
        <div class="card-title">12-Week Productivity Heatmap</div>
        <div class="heatmap-grid">
          ${heatmap.map((cell) => {
            const lv = cell.ratio === 0 ? "" : cell.ratio < 0.34 ? "lv1" : cell.ratio < 0.67 ? "lv2" : cell.ratio < 1 ? "lv3" : "lv4";
            return `<div class="heatmap-cell ${lv}" title="${cell.date}: ${cell.completed}/${cell.total}"></div>`;
          }).join("")}
        </div>
      </section>

      <section class="card">
        <div class="card-title">Skill Progression</div>
        ${state.skills.length === 0 ? `<p class="text-sm text-muted">Create skills in the Skills module to track XP distribution here.</p>` : `
          <div class="stack" style="gap:10px">
            ${state.skills.map((sk) => {
              const info = getSkillLevelInfo(sk.xp);
              return `
                <div>
                  <div class="row-between text-sm mb-1"><span>${escapeHTML(sk.name)}</span><span class="badge">Lv. ${info.level} · ${info.xp} XP</span></div>
                  <div class="progress-bar"><div class="progress-fill" style="width:${info.pct}%;background:${escapeHTML(sk.color)}"></div></div>
                </div>
              `;
            }).join("")}
          </div>
        `}
      </section>
    </div>
  `;

  container.querySelectorAll("[data-ap]").forEach((b) => {
    b.addEventListener("click", () => { periodDays = Number(b.dataset.ap); render(container, ctx); });
  });
  container.querySelector("#an-exp-tasks")?.addEventListener("click", () => { exportTasksCSV(state.tasks); showToast("Exported tasks CSV", { type: "success" }); });
  container.querySelector("#an-exp-focus")?.addEventListener("click", () => { exportFocusCSV(state.focusHistory); showToast("Exported focus CSV", { type: "success" }); });
  container.querySelector("#an-exp-habits")?.addEventListener("click", () => { exportHabitsCSV(state.habits); showToast("Exported habits CSV", { type: "success" }); });
  container.querySelector("#an-exp-json")?.addEventListener("click", () => { exportJSONBackup(state); showToast("Exported JSON backup", { type: "success" }); });
}
