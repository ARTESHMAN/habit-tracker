import { toISODate, getWeekdayShort, formatDisplayDate } from "../utils/date.js";
import { escapeHTML, formatHours, formatMinutes, uid } from "../utils/format.js";
import { icon, renderEmptyState, openModal, showToast } from "../utils/dom.js";
import { getAvailableUnitsForDate, rescheduleMissedSessions } from "../engine/planner.js";

let planFilter = "pending";

export function render(container, ctx) {
  const { state, store, actions } = ctx;
  const today = toISODate();
  const lang = state.settings.language || "en";
  const calMode = state.settings.calendar || "gregorian";
  const report = state.planner.lastReport;

  const visibleSessions = state.sessions.filter((s) => {
    if (planFilter === "pending") return !s.done;
    if (planFilter === "today") return s.date === today;
    if (planFilter === "done") return s.done;
    return true;
  }).sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || "99:99").localeCompare(b.startTime || "99:99"));

  const grouped = {};
  for (const s of visibleSessions) {
    if (!grouped[s.date]) grouped[s.date] = [];
    grouped[s.date].push(s);
  }

  const totalSessions = state.sessions.length;
  const doneSessions = state.sessions.filter((s) => s.done).length;
  const totalPlannedHrs = state.sessions.reduce((s, x) => s + (Number(x.hours) || 0), 0);
  const totalActualMin = state.sessions.reduce((s, x) => s + (Number(x.actualMinutes) || 0), 0);
  const pct = totalSessions ? Math.round((doneSessions / totalSessions) * 100) : 0;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Smart Planner</h1>
        <p>${doneSessions}/${totalSessions} sessions completed (${pct}%) • Planned ${formatHours(totalPlannedHrs)} vs Actual ${formatMinutes(totalActualMin)}</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="pl-reschedule">${icon("repeat", 14)} Reschedule Missed</button>
        <button type="button" class="btn btn-ghost btn-sm" id="pl-add-manual">${icon("plus", 14)} Add Session</button>
        <button type="button" class="btn btn-primary btn-sm" id="pl-generate">${icon("sparkles", 14)} Generate Schedule</button>
      </div>
    </div>

    <div class="grid grid-asymmetric">
      <div class="stack">
        ${report?.warnings?.length ? `
          <div class="stack" style="gap:6px">
            ${report.warnings.map((w) => `
              <div class="callout ${w.type === "overdue" ? "callout-danger" : "callout-warning"}">
                ${icon("info", 16)}
                <div><strong>${w.type === "overdue" ? "Overdue Task" : "Capacity Warning"}:</strong> ${escapeHTML(w.message)}</div>
              </div>
            `).join("")}
          </div>
        ` : ""}

        <section class="card">
          <div class="card-header">
            <div class="card-title">${icon("calendar", 16)} Planned Sessions</div>
            <div class="tabs">
              ${[["pending", "Pending"], ["today", "Today"], ["done", "Done"], ["all", "All"]]
                .map(([id, lbl]) => `<button type="button" class="tab-btn ${planFilter === id ? "active" : ""}" data-plf="${id}">${lbl}</button>`).join("")}
            </div>
          </div>

          <div class="progress-bar lg"><div class="progress-fill ${pct === 100 ? "success" : ""}" style="width:${pct}%"></div></div>

          ${Object.keys(grouped).length === 0 ? renderEmptyState({
            iconName: "sparkles",
            title: "No sessions in this view",
            description: "Generate a smart schedule from your active tasks and deadlines. Completed and locked sessions are always preserved.",
            actionLabel: "Generate Smart Plan",
            actionAttr: 'id="pl-empty-gen"'
          }) : `
            <div class="stack" style="gap:14px">
              ${Object.keys(grouped).sort().map((dateISO) => {
                const items = grouped[dateISO];
                const capHrs = getAvailableUnitsForDate({
                  dateISO,
                  dailyCapacity: state.dailyCapacity,
                  weekdayCapacity: state.weekdayCapacity,
                  events: state.events
                }) / 2;
                const dayHrs = items.reduce((sum, x) => sum + (Number(x.hours) || 0), 0);
                return `
                  <div>
                    <div class="row-between mb-1">
                      <strong class="text-sm ${dateISO === today ? "text-accent" : ""}">${formatDisplayDate(dateISO, calMode, lang)} ${dateISO === today ? "· Today" : ""}</strong>
                      <span class="text-xs text-muted tabular">${formatHours(dayHrs)} / ${formatHours(capHrs)} cap</span>
                    </div>
                    <div class="stack" style="gap:6px">
                      ${items.map((s) => `
                        <div class="list-row ${s.done ? "done" : ""}">
                          <div class="row-main">
                            <input type="checkbox" ${s.done ? "checked" : ""} data-pl-toggle="${escapeHTML(s.id)}" />
                            <div style="min-width:0">
                              <div class="row-title">${escapeHTML(s.title)}</div>
                              <div class="row-meta">
                                ${s.startTime ? `<span class="badge">${escapeHTML(s.startTime)}–${escapeHTML(s.endTime)}</span>` : ""}
                                <span class="badge">${formatHours(s.hours)}</span>
                                ${s.actualMinutes > 0 ? `<span class="badge badge-info">Actual ${formatMinutes(s.actualMinutes)}</span>` : ""}
                                <span class="badge">${escapeHTML(s.kind)}</span>
                                ${s.locked ? `<span class="badge badge-accent">${icon("lock", 10)} Locked</span>` : ""}
                                ${s.overCapacity ? `<span class="badge badge-warning">Over capacity</span>` : ""}
                                ${s.reason ? `<span>${escapeHTML(s.reason)}</span>` : ""}
                              </div>
                            </div>
                          </div>
                          <div class="row">
                            <button type="button" class="btn-icon ${s.locked ? "active" : ""}" title="${s.locked ? "Unlock session" : "Lock session"}" data-pl-lock="${escapeHTML(s.id)}">${s.locked ? icon("lock", 13) : icon("unlock", 13)}</button>
                            <button type="button" class="btn-icon" title="Focus timer" data-pl-focus="${escapeHTML(s.taskId || "")}">${icon("play", 13)}</button>
                            <button type="button" class="btn-icon" title="Delete session" data-pl-del="${escapeHTML(s.id)}">${icon("trash", 13)}</button>
                          </div>
                        </div>
                      `).join("")}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          `}
        </section>

        ${report?.explanations?.length ? `
          <section class="card">
            <div class="card-header">
              <div class="card-title">${icon("info", 16)} Scheduling Explanation Log</div>
              <span class="badge badge-accent">${report.strategy}</span>
            </div>
            <div class="row-wrap text-xs text-muted mb-1">
              <span class="badge">Scheduled: ${formatHours(report.scheduledHours)}</span>
              <span class="badge">Preserved: ${report.preservedCount}</span>
              ${report.overflowHours > 0 ? `<span class="badge badge-warning">Overflow: ${formatHours(report.overflowHours)}</span>` : ""}
              ${report.beyondHorizonHours > 0 ? `<span class="badge">Beyond horizon: ${formatHours(report.beyondHorizonHours)}</span>` : ""}
            </div>
            <ul class="stack" style="gap:4px;padding-inline-start:18px;color:var(--text-secondary);font-size:.81rem">
              ${report.explanations.map((line) => `<li>${escapeHTML(line)}</li>`).join("")}
            </ul>
          </section>
        ` : ""}
      </div>

      <div class="stack">
        <section class="card">
          <div class="card-title">${icon("settings", 16)} Planner Configuration</div>
          <div class="form-grid-2">
            <div class="field">
              <label>Strategy</label>
              <select id="cfg-strategy">
                <option value="balanced" ${state.planner.strategy === "balanced" ? "selected" : ""}>Balanced Spread</option>
                <option value="urgency" ${state.planner.strategy === "urgency" ? "selected" : ""}>Urgency Front-Load</option>
                <option value="priority" ${state.planner.strategy === "priority" ? "selected" : ""}>Priority First</option>
              </select>
            </div>
            <div class="field">
              <label>Horizon (Days)</label>
              <select id="cfg-horizon">
                ${[7, 14, 21, 30].map((d) => `<option value="${d}" ${Number(state.planner.horizonDays) === d ? "selected" : ""}>${d} Days</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Max Session (Hours)</label>
              <input type="number" id="cfg-max-ses" min="0.5" max="6" step="0.5" value="${Number(state.planner.maxSessionHours) || 2}" />
            </div>
            <div class="field">
              <label>Break Between (Min)</label>
              <input type="number" id="cfg-break" min="0" max="60" step="5" value="${Number(state.planner.breakMinutes) || 15}" />
            </div>
            <div class="field">
              <label>Work Day Start</label>
              <input type="time" id="cfg-start" value="${escapeHTML(state.planner.workStartTime || "09:00")}" />
            </div>
            <div class="field">
              <label>Work Day End</label>
              <input type="time" id="cfg-end" value="${escapeHTML(state.planner.workEndTime || "21:00")}" />
            </div>
          </div>
          <button type="button" class="btn btn-primary" id="cfg-save-gen">${icon("sparkles", 14)} Save &amp; Rebuild Schedule</button>
        </section>

        <section class="card">
          <div class="card-title">${icon("calendar", 16)} Default Weekday Capacity (hrs)</div>
          <div class="form-grid-2">
            ${[1, 2, 3, 4, 5, 6, 0].map((wd) => `
              <div class="field">
                <label>${getWeekdayShort(wd, lang)}</label>
                <input type="number" min="0" max="16" step="0.5" data-wd-cap="${wd}" value="${Number(state.weekdayCapacity[wd] ?? 2)}" />
              </div>
            `).join("")}
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <div class="card-title">Specific Date Overrides</div>
          </div>
          <form id="pl-cap-form" class="form-grid-3">
            <input type="date" id="pl-cap-date" value="${today}" required />
            <input type="number" id="pl-cap-hrs" min="0" max="24" step="0.5" placeholder="hrs" required />
            <button type="submit" class="btn btn-secondary">Set</button>
          </form>
          <div class="stack" style="gap:5px;max-height:190px;overflow-y:auto">
            ${Object.keys(state.dailyCapacity).sort().length === 0
              ? `<p class="text-xs text-muted">No date overrides set.</p>`
              : Object.keys(state.dailyCapacity).sort().map((d) => `
                <div class="row-between text-sm" style="padding:4px 8px;background:var(--bg-input);border-radius:6px;border:1px solid var(--border)">
                  <span>${formatDisplayDate(d, calMode, lang)}</span>
                  <div class="row">
                    <strong class="tabular">${formatHours(state.dailyCapacity[d])}</strong>
                    <button type="button" class="btn-icon" style="width:24px;height:24px" data-del-cap="${d}">${icon("x", 12)}</button>
                  </div>
                </div>
              `).join("")}
          </div>
        </section>
      </div>
    </div>
  `;

  container.querySelector("#pl-generate")?.addEventListener("click", () => actions.runSmartPlanner());
  container.querySelector("#pl-empty-gen")?.addEventListener("click", () => actions.runSmartPlanner());
  container.querySelectorAll("[data-plf]").forEach((b) => {
    b.addEventListener("click", () => { planFilter = b.dataset.plf; render(container, ctx); });
  });
  container.querySelectorAll("[data-pl-toggle]").forEach((cb) => {
    cb.addEventListener("change", () => actions.toggleSession(cb.dataset.plToggle));
  });
  container.querySelectorAll("[data-pl-lock]").forEach((b) => {
    b.addEventListener("click", () => {
      store.update((s) => {
        const ses = s.sessions.find((x) => x.id === b.dataset.plLock);
        if (ses) ses.locked = !ses.locked;
      });
    });
  });
  container.querySelectorAll("[data-pl-focus]").forEach((b) => {
    b.addEventListener("click", () => {
      actions.setFocusTask(b.dataset.plFocus);
      ctx.navigate("focus");
    });
  });
  container.querySelectorAll("[data-pl-del]").forEach((b) => {
    b.addEventListener("click", () => {
      store.update((s) => {
        s.sessions = s.sessions.filter((x) => x.id !== b.dataset.plDel);
      }, { recordUndo: true, label: "Delete session" });
      showToast("Session removed", { type: "info", actionLabel: "Undo", onAction: () => store.undo() });
    });
  });

  container.querySelector("#pl-reschedule")?.addEventListener("click", () => {
    let moved = 0;
    store.update((s) => {
      const res = rescheduleMissedSessions({
        sessions: s.sessions,
        todayISO: today,
        dailyCapacity: s.dailyCapacity,
        weekdayCapacity: s.weekdayCapacity,
        events: s.events
      });
      s.sessions = res.sessions;
      moved = res.movedCount;
    }, { recordUndo: true, label: "Reschedule missed" });
    showToast(moved > 0 ? `Rescheduled ${moved} missed session(s).` : "No missed incomplete sessions found.", { type: moved > 0 ? "success" : "info" });
  });

  container.querySelector("#cfg-save-gen")?.addEventListener("click", () => {
    store.update((s) => {
      s.planner.strategy = container.querySelector("#cfg-strategy").value;
      s.planner.horizonDays = Number(container.querySelector("#cfg-horizon").value) || 14;
      s.planner.maxSessionHours = Math.max(0.5, Number(container.querySelector("#cfg-max-ses").value) || 2);
      s.planner.breakMinutes = Math.max(0, Number(container.querySelector("#cfg-break").value) || 15);
      s.planner.workStartTime = container.querySelector("#cfg-start").value || "09:00";
      s.planner.workEndTime = container.querySelector("#cfg-end").value || "21:00";
    });
    actions.runSmartPlanner();
  });

  container.querySelectorAll("[data-wd-cap]").forEach((inp) => {
    inp.addEventListener("change", () => {
      const wd = Number(inp.dataset.wdCap);
      const val = Math.max(0, Math.min(16, Number(inp.value) || 0));
      store.update((s) => { s.weekdayCapacity[wd] = val; });
    });
  });

  container.querySelector("#pl-cap-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const d = container.querySelector("#pl-cap-date").value;
    const h = Number(container.querySelector("#pl-cap-hrs").value);
    if (!d || !Number.isFinite(h) || h < 0 || h > 24) return;
    store.update((s) => { s.dailyCapacity[d] = h; });
    showToast(`Set ${d} capacity to ${formatHours(h)}`, { type: "success" });
  });

  container.querySelectorAll("[data-del-cap]").forEach((b) => {
    b.addEventListener("click", () => {
      store.update((s) => { delete s.dailyCapacity[b.dataset.delCap]; });
    });
  });

  container.querySelector("#pl-add-manual")?.addEventListener("click", () => {
    openModal({
      title: "Add Manual / Locked Session",
      bodyHTML: `
        <div class="stack">
          <div class="field"><label>Title *</label><input type="text" id="ms-title" placeholder="e.g. Exam Prep Block" /></div>
          <div class="form-grid-2">
            <div class="field"><label>Date</label><input type="date" id="ms-date" value="${today}" /></div>
            <div class="field"><label>Duration (hrs)</label><input type="number" id="ms-hrs" min="0.5" max="12" step="0.5" value="1.5" /></div>
          </div>
          <div class="form-grid-2">
            <div class="field"><label>Start Time</label><input type="time" id="ms-start" value="14:00" /></div>
            <div class="field"><label>End Time</label><input type="time" id="ms-end" value="15:30" /></div>
          </div>
          <div class="field"><label>Link Task (optional)</label>
            <select id="ms-task"><option value="">None</option>${state.tasks.filter((t) => !t.archived).map((t) => `<option value="${escapeHTML(t.id)}">${escapeHTML(t.title)}</option>`).join("")}</select>
          </div>
          <label class="row text-sm"><input type="checkbox" id="ms-locked" checked /><span>Lock session (Smart Planner will not move it)</span></label>
        </div>
      `,
      confirmText: "Add Session",
      onConfirm: (dlg) => {
        const title = dlg.querySelector("#ms-title").value.trim();
        if (!title) { showToast("Session title required.", { type: "warning" }); return false; }
        store.update((s) => {
          s.sessions.push({
            id: uid("ses"),
            taskId: dlg.querySelector("#ms-task").value,
            title,
            date: dlg.querySelector("#ms-date").value || today,
            startTime: dlg.querySelector("#ms-start").value,
            endTime: dlg.querySelector("#ms-end").value,
            hours: Math.max(0.5, Number(dlg.querySelector("#ms-hrs").value) || 1),
            actualMinutes: 0,
            kind: "study",
            stepIndex: 0,
            locked: dlg.querySelector("#ms-locked").checked,
            done: false,
            overCapacity: false,
            reason: "manual session"
          });
        });
        return true;
      }
    });
  });
}
