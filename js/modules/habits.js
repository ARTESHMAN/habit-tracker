import { toISODate, addDaysISO, getWeekdayShort, getWeekday } from "../utils/date.js";
import { escapeHTML, uid } from "../utils/format.js";
import { icon, renderEmptyState, openModal, confirmDialog, showToast } from "../utils/dom.js";
import {
  getHabitProgressOnDate,
  setHabitValueForDate,
  calculateHabitStreaks,
  calculateHabitSuccessRate,
  getWeeklyCompletionCount,
  getMonthlyCompletionCount,
  buildHeatmapData
} from "../engine/habits.js";

let habitFilter = "active";

export function render(container, ctx) {
  const { state, store, actions } = ctx;
  const today = toISODate();
  const lang = state.settings.language || "en";

  const weekDates = [];
  for (let i = 6; i >= 0; i--) weekDates.push(addDaysISO(today, -i));

  const visible = state.habits.filter((h) => {
    if (habitFilter === "active") return !h.paused;
    if (habitFilter === "paused") return h.paused;
    return true;
  });

  const heatmap = buildHeatmapData(state.habits, 84, today);
  const avgRate = state.habits.filter((h) => !h.paused).length
    ? Math.round(state.habits.filter((h) => !h.paused).reduce((s, h) => s + calculateHabitSuccessRate(h, 30, today), 0) / state.habits.filter((h) => !h.paused).length)
    : 0;

  const openHabitModal = (existing = null) => {
    const h = existing || {
      title: "", category: "Health", type: "binary", frequency: "daily",
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6], weeklyTarget: 5, targetValue: 1, unit: "",
      color: "#10b981", paused: false, notes: "", skillId: ""
    };

    openModal({
      title: existing ? "Edit Habit" : "New Habit",
      wide: true,
      confirmText: existing ? "Save Habit" : "Create Habit",
      bodyHTML: `
        <div class="stack">
          <div class="form-grid-2">
            <div class="field"><label>Habit Name *</label><input type="text" id="mh-title" value="${escapeHTML(h.title)}" placeholder="e.g. Deep Work, Read Pages, Workout" /></div>
            <div class="field"><label>Category</label><input type="text" id="mh-cat" value="${escapeHTML(h.category)}" list="habit-cats" />
              <datalist id="habit-cats"><option value="Study"></option><option value="Health"></option><option value="Mindfulness"></option><option value="Work"></option><option value="Skill"></option></datalist>
            </div>
          </div>
          <div class="form-grid-3">
            <div class="field"><label>Tracking Type</label>
              <select id="mh-type">
                <option value="binary" ${h.type === "binary" ? "selected" : ""}>Yes / No</option>
                <option value="quantity" ${h.type === "quantity" ? "selected" : ""}>Quantity</option>
                <option value="time" ${h.type === "time" ? "selected" : ""}>Time-based</option>
              </select>
            </div>
            <div class="field"><label>Target Value</label><input type="number" id="mh-target" min="1" max="1000" value="${Number(h.targetValue) || 1}" /></div>
            <div class="field"><label>Unit</label><input type="text" id="mh-unit" value="${escapeHTML(h.unit || "")}" placeholder="min / pages / L" /></div>
          </div>
          <div class="form-grid-3">
            <div class="field"><label>Schedule</label>
              <select id="mh-freq">
                <option value="daily" ${h.frequency === "daily" ? "selected" : ""}>Daily</option>
                <option value="weekly" ${h.frequency === "weekly" ? "selected" : ""}>Weekly Target</option>
                <option value="monthly" ${h.frequency === "monthly" ? "selected" : ""}>Monthly Target</option>
                <option value="custom" ${h.frequency === "custom" ? "selected" : ""}>Custom Weekdays</option>
              </select>
            </div>
            <div class="field"><label>Weekly Target</label><input type="number" id="mh-wk" min="1" max="7" value="${Number(h.weeklyTarget) || 5}" /></div>
            <div class="field"><label>Linked Skill</label>
              <select id="mh-skill">
                <option value="">None</option>
                ${state.skills.map((s) => `<option value="${escapeHTML(s.id)}" ${h.skillId === s.id ? "selected" : ""}>${escapeHTML(s.name)}</option>`).join("")}
              </select>
            </div>
          </div>
          <div class="field">
            <label>Custom Days (if Custom Weekdays selected)</label>
            <div class="row-wrap">
              ${[0, 1, 2, 3, 4, 5, 6].map((wd) => `
                <label class="badge" style="cursor:pointer">
                  <input type="checkbox" data-mh-wd="${wd}" ${(h.daysOfWeek || []).includes(wd) ? "checked" : ""} />
                  ${getWeekdayShort(wd, lang)}
                </label>
              `).join("")}
            </div>
          </div>
          <div class="field"><label>Notes</label><textarea id="mh-notes" placeholder="Trigger, cue, or reward...">${escapeHTML(h.notes || "")}</textarea></div>
          <label class="row text-sm"><input type="checkbox" id="mh-paused" ${h.paused ? "checked" : ""} /><span>Pause habit (preserves streak history)</span></label>
        </div>
      `,
      onConfirm: (dlg) => {
        const title = dlg.querySelector("#mh-title").value.trim();
        if (!title) { showToast("Habit name is required.", { type: "warning" }); return false; }
        const type = dlg.querySelector("#mh-type").value;
        const targetValue = type === "binary" ? 1 : Math.max(1, Number(dlg.querySelector("#mh-target").value) || 1);
        const daysOfWeek = [...dlg.querySelectorAll("[data-mh-wd]:checked")].map((el) => Number(el.dataset.mhWd));
        const payload = {
          title,
          category: dlg.querySelector("#mh-cat").value.trim() || "General",
          type,
          targetValue,
          unit: dlg.querySelector("#mh-unit").value.trim() || (type === "time" ? "min" : ""),
          frequency: dlg.querySelector("#mh-freq").value,
          weeklyTarget: Math.max(1, Math.min(7, Number(dlg.querySelector("#mh-wk").value) || 5)),
          daysOfWeek: daysOfWeek.length ? daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
          skillId: dlg.querySelector("#mh-skill").value,
          notes: dlg.querySelector("#mh-notes").value,
          paused: dlg.querySelector("#mh-paused").checked
        };
        store.update((s) => {
          if (existing) {
            const target = s.habits.find((x) => x.id === existing.id);
            if (target) Object.assign(target, payload);
          } else {
            s.habits.push({
              id: uid("hab"),
              ...payload,
              color: "#10b981",
              completedDates: [],
              logs: {},
              createdAt: today
            });
          }
        }, { recordUndo: true, label: existing ? "Edit habit" : "Create habit" });
        return true;
      }
    });
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Habit Engine</h1>
        <p>${state.habits.filter((h) => !h.paused).length} active habits • ${avgRate}% 30-day average success rate</p>
      </div>
      <div class="page-actions">
        <div class="tabs">
          <button type="button" class="tab-btn ${habitFilter === "active" ? "active" : ""}" data-hf="active">Active</button>
          <button type="button" class="tab-btn ${habitFilter === "paused" ? "active" : ""}" data-hf="paused">Paused</button>
          <button type="button" class="tab-btn ${habitFilter === "all" ? "active" : ""}" data-hf="all">All</button>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-habit">${icon("plus", 14)} New Habit</button>
      </div>
    </div>

    <div class="card mb-2">
      <div class="card-header">
        <div class="card-title">${icon("flame", 16)} 12-Week Consistency Heatmap</div>
        <span class="badge badge-accent">${avgRate}% 30d avg</span>
      </div>
      <div class="heatmap-grid">
        ${heatmap.map((cell) => {
          const lv = cell.ratio === 0 ? "" : cell.ratio < 0.34 ? "lv1" : cell.ratio < 0.67 ? "lv2" : cell.ratio < 1 ? "lv3" : "lv4";
          return `<div class="heatmap-cell ${lv}" title="${cell.date}: ${cell.completed}/${cell.total}"></div>`;
        }).join("")}
      </div>
    </div>

    ${visible.length === 0 ? `<div class="card">${renderEmptyState({
      iconName: "repeat",
      title: "No habits in this view",
      description: "Build daily, weekly, monthly, time-based, or quantity-based habits with streaks and heatmaps.",
      actionLabel: "Add Habit",
      actionAttr: 'id="btn-empty-habit"'
    })}</div>` : `
      <div class="card">
        <div class="stack" style="gap:10px">
          ${visible.map((h) => {
            const streak = calculateHabitStreaks(h, today);
            const rate30 = calculateHabitSuccessRate(h, 30, today);
            const wkDone = getWeeklyCompletionCount(h, today, 1);
            const moDone = getMonthlyCompletionCount(h, today);
            const todayProg = getHabitProgressOnDate(h, today);

            return `
              <div class="list-row" style="flex-wrap:wrap">
                <div style="min-width:220px;flex:1">
                  <div class="row">
                    <span class="row-title">${escapeHTML(h.title)}</span>
                    ${h.paused ? `<span class="badge badge-warning">Paused</span>` : ""}
                  </div>
                  <div class="row-meta">
                    <span class="badge">${escapeHTML(h.category)}</span>
                    <span class="badge">${escapeHTML(h.frequency)}</span>
                    ${h.type !== "binary" ? `<span class="badge badge-info">${todayProg.value}/${todayProg.target} ${escapeHTML(h.unit)}</span>` : ""}
                    <span>${icon("flame", 11)} ${streak.current}${streak.unit || "d"} (best ${streak.best}${streak.unit || "d"})</span>
                    <span>${rate30}% rate</span>
                    ${h.frequency === "weekly" ? `<span>Week: ${wkDone}/${h.weeklyTarget}</span>` : ""}
                    ${h.frequency === "monthly" ? `<span>Month: ${moDone}</span>` : ""}
                  </div>
                  ${h.notes ? `<div class="text-xs text-muted mt-1">${escapeHTML(h.notes)}</div>` : ""}
                </div>

                <div class="row" style="gap:5px">
                  ${weekDates.map((d) => {
                    const p = getHabitProgressOnDate(h, d);
                    const wd = getWeekdayShort(getWeekday(d), lang).slice(0, 2);
                    return `
                      <div style="display:flex;flex-direction:column;align-items:center;gap:2px">
                        <span class="text-xs text-muted">${wd}</span>
                        <button type="button" class="habit-day-btn ${p.completed ? "done" : p.ratio > 0 ? "partial" : ""}" data-hab-cell="${escapeHTML(h.id)}|${d}" title="${d}: ${p.value}/${p.target}">
                          ${p.completed ? icon("check", 12) : (p.value > 0 ? p.value : "")}
                        </button>
                      </div>
                    `;
                  }).join("")}
                </div>

                <div class="row">
                  <button type="button" class="btn-icon" title="${h.paused ? "Resume" : "Pause"}" data-hab-pause="${escapeHTML(h.id)}">${h.paused ? icon("play", 13) : icon("pause", 13)}</button>
                  <button type="button" class="btn-icon" title="Edit" data-hab-edit="${escapeHTML(h.id)}">${icon("edit", 13)}</button>
                  <button type="button" class="btn-icon" title="Delete" data-hab-del="${escapeHTML(h.id)}">${icon("trash", 13)}</button>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `}
  `;

  container.querySelector("#btn-new-habit")?.addEventListener("click", () => openHabitModal());
  container.querySelector("#btn-empty-habit")?.addEventListener("click", () => openHabitModal());
  container.querySelectorAll("[data-hf]").forEach((btn) => {
    btn.addEventListener("click", () => { habitFilter = btn.dataset.hf; render(container, ctx); });
  });

  container.querySelectorAll("[data-hab-cell]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [id, dateISO] = btn.dataset.habCell.split("|");
      const h = state.habits.find((x) => x.id === id);
      if (!h) return;
      if (h.type === "binary") {
        actions.toggleHabitQuick(id, dateISO);
      } else {
        const cur = getHabitProgressOnDate(h, dateISO).value;
        openModal({
          title: `Log: ${h.title}`,
          bodyHTML: `<div class="field"><label>${dateISO} (target: ${h.targetValue} ${escapeHTML(h.unit)})</label><input type="number" id="hab-log-val" min="0" step="1" value="${cur}" /></div>`,
          confirmText: "Save",
          onConfirm: (dlg) => {
            const val = Math.max(0, Number(dlg.querySelector("#hab-log-val").value) || 0);
            store.update((s) => {
              const idx = s.habits.findIndex((x) => x.id === id);
              if (idx >= 0) s.habits[idx] = setHabitValueForDate(s.habits[idx], dateISO, val);
            });
            const updated = store.get().habits.find((x) => x.id === id);
            if (updated && getHabitProgressOnDate(updated, dateISO).completed) {
              actions.onHabitCompletedReward(updated, dateISO);
            }
          }
        });
      }
    });
  });

  container.querySelectorAll("[data-hab-pause]").forEach((btn) => {
    btn.addEventListener("click", () => {
      store.update((s) => {
        const h = s.habits.find((x) => x.id === btn.dataset.habPause);
        if (h) h.paused = !h.paused;
      });
    });
  });

  container.querySelectorAll("[data-hab-edit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const h = state.habits.find((x) => x.id === btn.dataset.habEdit);
      if (h) openHabitModal(h);
    });
  });

  container.querySelectorAll("[data-hab-del]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const h = state.habits.find((x) => x.id === btn.dataset.habDel);
      if (!h) return;
      const ok = await confirmDialog({ title: "Delete Habit", message: `Delete "${h.title}" and its completion history?`, confirmText: "Delete", danger: true });
      if (!ok) return;
      store.update((s) => { s.habits = s.habits.filter((x) => x.id !== h.id); }, { recordUndo: true, label: "Delete habit" });
      showToast("Habit deleted", { type: "info", actionLabel: "Undo", onAction: () => store.undo() });
    });
  });
}
