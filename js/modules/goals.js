import { toISODate, diffDaysISO, formatDisplayDate } from "../utils/date.js";
import { escapeHTML, formatRelativeDays, uid } from "../utils/format.js";
import { icon, renderEmptyState, openModal, confirmDialog, showToast } from "../utils/dom.js";

let goalFilter = "all";

export function render(container, ctx) {
  const { state, store, actions } = ctx;
  const today = toISODate();
  const calMode = state.settings.calendar || "gregorian";
  const lang = state.settings.language || "en";

  const visible = state.goals.filter((g) => goalFilter === "all" || g.horizon === goalFilter);
  const goalMap = new Map(state.goals.map((g) => [g.id, g]));

  const openGoalModal = (existing = null) => {
    const g = existing || { title: "", horizon: "quarterly", status: "active", dueDate: "", progress: 0, milestones: [], projectIds: [], skillIds: [], dependencyIds: [], notes: "" };
    const otherGoals = state.goals.filter((x) => !existing || x.id !== existing.id);

    openModal({
      title: existing ? "Edit Goal" : "New Goal",
      wide: true,
      confirmText: existing ? "Save Goal" : "Create Goal",
      bodyHTML: `
        <div class="stack">
          <div class="field"><label>Goal Title *</label><input type="text" id="mg-title" value="${escapeHTML(g.title)}" placeholder="e.g. Finish Semester with 3.8+ GPA" /></div>
          <div class="form-grid-3">
            <div class="field"><label>Horizon</label>
              <select id="mg-horizon">
                <option value="monthly" ${g.horizon === "monthly" ? "selected" : ""}>Monthly</option>
                <option value="quarterly" ${g.horizon === "quarterly" ? "selected" : ""}>Quarterly</option>
                <option value="yearly" ${g.horizon === "yearly" ? "selected" : ""}>Yearly</option>
              </select>
            </div>
            <div class="field"><label>Status</label>
              <select id="mg-status">
                <option value="active" ${g.status === "active" ? "selected" : ""}>Active</option>
                <option value="completed" ${g.status === "completed" ? "selected" : ""}>Completed</option>
                <option value="paused" ${g.status === "paused" ? "selected" : ""}>Paused</option>
              </select>
            </div>
            <div class="field"><label>Target Date</label><input type="date" id="mg-due" value="${escapeHTML(g.dueDate || "")}" /></div>
          </div>
          <div class="field"><label>Milestones (one per line)</label>
            <textarea id="mg-ms" placeholder="Complete midterms&#10;Ship capstone project">${escapeHTML((g.milestones || []).map((m) => m.title).join("\n"))}</textarea>
          </div>
          <div class="form-grid-2">
            <div class="field"><label>Linked Projects</label>
              <select id="mg-proj" multiple style="min-height:60px">${state.projects.map((p) => `<option value="${escapeHTML(p.id)}" ${(g.projectIds || []).includes(p.id) ? "selected" : ""}>${escapeHTML(p.title)}</option>`).join("")}</select>
            </div>
            <div class="field"><label>Linked Skills</label>
              <select id="mg-sk" multiple style="min-height:60px">${state.skills.map((s) => `<option value="${escapeHTML(s.id)}" ${(g.skillIds || []).includes(s.id) ? "selected" : ""}>${escapeHTML(s.name)}</option>`).join("")}</select>
            </div>
          </div>
          ${otherGoals.length ? `
            <div class="field"><label>Dependencies</label>
              <select id="mg-deps" multiple style="min-height:52px">${otherGoals.map((o) => `<option value="${escapeHTML(o.id)}" ${(g.dependencyIds || []).includes(o.id) ? "selected" : ""}>${escapeHTML(o.title)}</option>`).join("")}</select>
            </div>
          ` : ""}
          <div class="field"><label>Notes</label><textarea id="mg-notes">${escapeHTML(g.notes || "")}</textarea></div>
        </div>
      `,
      onConfirm: (dlg) => {
        const title = dlg.querySelector("#mg-title").value.trim();
        if (!title) { showToast("Goal title required.", { type: "warning" }); return false; }
        const oldMs = new Map((g.milestones || []).map((m) => [m.title.trim(), m]));
        const milestones = dlg.querySelector("#mg-ms").value.split("\n").map((x) => x.trim()).filter(Boolean)
          .map((line) => oldMs.get(line) || { id: uid("gms"), title: line, done: false });
        const depEl = dlg.querySelector("#mg-deps");
        const status = dlg.querySelector("#mg-status").value;
        const doneMs = milestones.filter((m) => m.done).length;
        const progress = status === "completed" ? 100 : (milestones.length ? Math.round((doneMs / milestones.length) * 100) : (g.progress || 0));

        const payload = {
          title,
          horizon: dlg.querySelector("#mg-horizon").value,
          status,
          dueDate: dlg.querySelector("#mg-due").value,
          progress,
          milestones,
          projectIds: [...dlg.querySelector("#mg-proj").selectedOptions].map((o) => o.value),
          skillIds: [...dlg.querySelector("#mg-sk").selectedOptions].map((o) => o.value),
          dependencyIds: depEl ? [...depEl.selectedOptions].map((o) => o.value) : (g.dependencyIds || []),
          notes: dlg.querySelector("#mg-notes").value
        };

        store.update((s) => {
          if (existing) {
            const target = s.goals.find((x) => x.id === existing.id);
            if (target) {
              Object.assign(target, payload);
              if (status === "completed" && !target.completedAt) target.completedAt = new Date().toISOString();
            }
          } else {
            s.goals.push({ id: uid("gl"), ...payload, completedAt: status === "completed" ? new Date().toISOString() : null });
          }
        });
        if (status === "completed" && existing?.status !== "completed") {
          actions.onGoalCompletedReward(existing?.id || title);
        }
        return true;
      }
    });
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Goals</h1>
        <p>${state.goals.filter((g) => g.status === "active").length} active · ${state.goals.filter((g) => g.status === "completed").length} completed</p>
      </div>
      <div class="page-actions">
        <div class="tabs">
          ${[["all", "All"], ["monthly", "Monthly"], ["quarterly", "Quarterly"], ["yearly", "Yearly"]]
            .map(([id, lbl]) => `<button type="button" class="tab-btn ${goalFilter === id ? "active" : ""}" data-gf="${id}">${lbl}</button>`).join("")}
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-goal">${icon("plus", 14)} New Goal</button>
      </div>
    </div>

    ${visible.length === 0 ? `<div class="card">${renderEmptyState({
      iconName: "target",
      title: "Set your long-term compass",
      description: "Define monthly, quarterly, and yearly goals linked to your projects, skills, and milestones.",
      actionLabel: "Create Goal",
      actionAttr: 'id="btn-empty-goal"'
    })}</div>` : `
      <div class="grid grid-2">
        ${visible.map((g) => {
          const diff = g.dueDate ? diffDaysISO(today, g.dueDate) : null;
          const msDone = (g.milestones || []).filter((m) => m.done).length;
          const msTotal = (g.milestones || []).length;
          const pct = g.status === "completed" ? 100 : (msTotal ? Math.round((msDone / msTotal) * 100) : g.progress);
          const deps = (g.dependencyIds || []).map((id) => goalMap.get(id)).filter((d) => d && d.status !== "completed");

          return `
            <article class="card">
              <div class="card-header">
                <div>
                  <div class="row">
                    <h3>${escapeHTML(g.title)}</h3>
                    <span class="badge badge-accent">${escapeHTML(g.horizon)}</span>
                  </div>
                </div>
                <div class="row">
                  <button type="button" class="btn-icon" data-edit-goal="${escapeHTML(g.id)}">${icon("edit", 14)}</button>
                  <button type="button" class="btn-icon" data-del-goal="${escapeHTML(g.id)}">${icon("trash", 14)}</button>
                </div>
              </div>
              <div class="row-wrap text-xs text-muted">
                <span class="badge ${g.status === "completed" ? "badge-success" : "badge-info"}">${escapeHTML(g.status)}</span>
                ${g.dueDate ? `<span class="badge ${diff < 0 && g.status !== "completed" ? "badge-danger" : diff <= 14 ? "badge-warning" : ""}">${formatDisplayDate(g.dueDate, calMode, lang)} (${formatRelativeDays(diff, lang)})</span>` : ""}
                ${deps.length ? `<span class="badge badge-warning">${icon("lock", 10)} After: ${escapeHTML(deps[0].title)}</span>` : ""}
              </div>
              <div>
                <div class="row-between text-xs text-muted mb-1"><span>Progress</span><span class="tabular">${pct}%</span></div>
                <div class="progress-bar"><div class="progress-fill ${pct === 100 ? "success" : ""}" style="width:${pct}%"></div></div>
              </div>
              ${msTotal ? `
                <div class="stack" style="gap:4px">
                  ${g.milestones.map((m) => `
                    <label class="row text-sm" style="cursor:pointer;${m.done ? "opacity:.6;text-decoration:line-through" : ""}">
                      <input type="checkbox" ${m.done ? "checked" : ""} data-goal-ms="${escapeHTML(g.id)}|${escapeHTML(m.id)}" />
                      <span>${escapeHTML(m.title)}</span>
                    </label>
                  `).join("")}
                </div>
              ` : ""}
            </article>
          `;
        }).join("")}
      </div>
    `}
  `;

  container.querySelector("#btn-new-goal")?.addEventListener("click", () => openGoalModal());
  container.querySelector("#btn-empty-goal")?.addEventListener("click", () => openGoalModal());
  container.querySelectorAll("[data-gf]").forEach((b) => {
    b.addEventListener("click", () => { goalFilter = b.dataset.gf; render(container, ctx); });
  });
  container.querySelectorAll("[data-edit-goal]").forEach((b) => {
    b.addEventListener("click", () => {
      const g = state.goals.find((x) => x.id === b.dataset.editGoal);
      if (g) openGoalModal(g);
    });
  });
  container.querySelectorAll("[data-del-goal]").forEach((b) => {
    b.addEventListener("click", async () => {
      const g = state.goals.find((x) => x.id === b.dataset.delGoal);
      if (!g) return;
      const ok = await confirmDialog({ title: "Delete Goal", message: `Delete "${g.title}"?`, confirmText: "Delete", danger: true });
      if (!ok) return;
      store.update((s) => { s.goals = s.goals.filter((x) => x.id !== g.id); }, { recordUndo: true, label: "Delete goal" });
    });
  });
  container.querySelectorAll("[data-goal-ms]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const [gId, mId] = cb.dataset.goalMs.split("|");
      store.update((s) => {
        const g = s.goals.find((x) => x.id === gId);
        const m = g?.milestones?.find((x) => x.id === mId);
        if (m) {
          m.done = cb.checked;
          const done = g.milestones.filter((x) => x.done).length;
          g.progress = Math.round((done / g.milestones.length) * 100);
          if (done === g.milestones.length && g.status !== "completed") {
            g.status = "completed";
            g.completedAt = new Date().toISOString();
          }
        }
      });
    });
  });
}
