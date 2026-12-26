import { escapeHTML, formatHours, formatMinutes, uid } from "../utils/format.js";
import { icon, renderEmptyState, openModal, confirmDialog, showToast } from "../utils/dom.js";
import { formatDisplayDate } from "../utils/date.js";

let projFilter = "active";

export function render(container, ctx) {
  const { state, store, actions } = ctx;
  const calMode = state.settings.calendar || "gregorian";
  const lang = state.settings.language || "en";

  const projects = state.projects.filter((p) => {
    if (projFilter === "all") return true;
    return p.status === projFilter;
  });

  const openProjectModal = (existing = null) => {
    const p = existing || { title: "", description: "", status: "active", color: "#63D8E8", dueDate: "", skillId: "", milestones: [], notes: "" };
    openModal({
      title: existing ? "Edit Project" : "New Project",
      wide: true,
      confirmText: existing ? "Save Project" : "Create Project",
      bodyHTML: `
        <div class="stack">
          <div class="field"><label>Project Title *</label><input type="text" id="mp-title" value="${escapeHTML(p.title)}" placeholder="e.g. Momentum OS Launch" /></div>
          <div class="field"><label>Description</label><textarea id="mp-desc" placeholder="Outcome and scope...">${escapeHTML(p.description)}</textarea></div>
          <div class="form-grid-3">
            <div class="field"><label>Status</label>
              <select id="mp-status">
                <option value="active" ${p.status === "active" ? "selected" : ""}>Active</option>
                <option value="on_hold" ${p.status === "on_hold" ? "selected" : ""}>On Hold</option>
                <option value="completed" ${p.status === "completed" ? "selected" : ""}>Completed</option>
                <option value="archived" ${p.status === "archived" ? "selected" : ""}>Archived</option>
              </select>
            </div>
            <div class="field"><label>Deadline</label><input type="date" id="mp-due" value="${escapeHTML(p.dueDate)}" /></div>
            <div class="field"><label>Color</label><input type="color" id="mp-color" value="${escapeHTML(p.color || "#6366f1")}" style="height:36px;padding:3px" /></div>
          </div>
          <div class="field"><label>Linked Skill</label>
            <select id="mp-skill">
              <option value="">None</option>
              ${state.skills.map((s) => `<option value="${escapeHTML(s.id)}" ${p.skillId === s.id ? "selected" : ""}>${escapeHTML(s.name)}</option>`).join("")}
            </select>
          </div>
          <div class="field"><label>Milestones (one per line)</label>
            <textarea id="mp-ms" placeholder="Architecture design&#10;MVP complete&#10;Public launch">${escapeHTML((p.milestones || []).map((m) => m.title).join("\n"))}</textarea>
          </div>
          <div class="field"><label>Notes</label><textarea id="mp-notes">${escapeHTML(p.notes)}</textarea></div>
        </div>
      `,
      onConfirm: (dlg) => {
        const title = dlg.querySelector("#mp-title").value.trim();
        if (!title) { showToast("Project title is required.", { type: "warning" }); return false; }
        const oldMs = new Map((p.milestones || []).map((m) => [m.title.trim(), m]));
        const milestones = dlg.querySelector("#mp-ms").value.split("\n").map((x) => x.trim()).filter(Boolean)
          .map((line) => oldMs.get(line) || { id: uid("ms"), title: line, done: false });
        const payload = {
          title,
          description: dlg.querySelector("#mp-desc").value,
          status: dlg.querySelector("#mp-status").value,
          dueDate: dlg.querySelector("#mp-due").value,
          color: dlg.querySelector("#mp-color").value,
          skillId: dlg.querySelector("#mp-skill").value,
          milestones,
          notes: dlg.querySelector("#mp-notes").value
        };
        store.update((s) => {
          if (existing) {
            const target = s.projects.find((x) => x.id === existing.id);
            if (target) Object.assign(target, payload);
          } else {
            s.projects.push({ id: uid("proj"), ...payload, createdAt: new Date().toISOString() });
          }
        }, { recordUndo: true, label: existing ? "Edit project" : "Create project" });
        return true;
      }
    });
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Projects</h1>
        <p>${state.projects.filter((p) => p.status === "active").length} active project(s) tracking milestones, tasks, and invested time</p>
      </div>
      <div class="page-actions">
        <div class="tabs">
          ${[["active", "Active"], ["on_hold", "On Hold"], ["completed", "Completed"], ["archived", "Archived"], ["all", "All"]]
            .map(([id, lbl]) => `<button type="button" class="tab-btn ${projFilter === id ? "active" : ""}" data-pf="${id}">${lbl}</button>`).join("")}
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-proj">${icon("plus", 14)} New Project</button>
      </div>
    </div>

    ${projects.length === 0 ? `<div class="card">${renderEmptyState({
      iconName: "folder",
      title: "No projects here",
      description: "Group related tasks, milestones, and study hours into structured projects.",
      actionLabel: "Create Project",
      actionAttr: 'id="btn-empty-proj"'
    })}</div>` : `
      <div class="grid grid-2">
        ${projects.map((p) => {
          const linkedTasks = state.tasks.filter((t) => t.projectId === p.id && !t.archived);
          const doneTasks = linkedTasks.filter((t) => t.status === "done").length;
          const totalMin = linkedTasks.reduce((sum, t) => sum + (Number(t.actualMinutes) || 0), 0);
          const estHours = linkedTasks.reduce((sum, t) => sum + (Number(t.estimatedHours) || 0), 0);
          const msDone = (p.milestones || []).filter((m) => m.done).length;
          const msTotal = (p.milestones || []).length;
          const totalUnits = linkedTasks.length + msTotal;
          const doneUnits = doneTasks + msDone;
          const pct = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : (p.status === "completed" ? 100 : 0);

          return `
            <article class="card">
              <div class="card-header">
                <div class="row" style="min-width:0">
                  <span style="width:10px;height:10px;border-radius:50%;background:${escapeHTML(p.color)};flex-shrink:0"></span>
                  <h3 class="truncate">${escapeHTML(p.title)}</h3>
                </div>
                <div class="row">
                  <span class="badge">${escapeHTML(p.status.replace("_", " "))}</span>
                  <button type="button" class="btn-icon" data-edit-proj="${escapeHTML(p.id)}">${icon("edit", 14)}</button>
                  <button type="button" class="btn-icon" data-del-proj="${escapeHTML(p.id)}">${icon("trash", 14)}</button>
                </div>
              </div>
              ${p.description ? `<p class="text-sm text-secondary">${escapeHTML(p.description)}</p>` : ""}
              <div>
                <div class="row-between text-xs text-muted mb-1">
                  <span>Progress</span>
                  <span class="tabular">${pct}%</span>
                </div>
                <div class="progress-bar"><div class="progress-fill ${pct === 100 ? "success" : ""}" style="width:${pct}%;background:${pct < 100 ? escapeHTML(p.color) : ""}"></div></div>
              </div>
              <div class="row-wrap text-xs text-muted">
                <span class="badge">${doneTasks}/${linkedTasks.length} tasks</span>
                <span class="badge">${msDone}/${msTotal} milestones</span>
                <span class="badge">${formatHours(estHours)} est</span>
                <span class="badge badge-info">${formatMinutes(totalMin)} tracked</span>
                ${p.dueDate ? `<span class="badge badge-warning">Due ${formatDisplayDate(p.dueDate, calMode, lang)}</span>` : ""}
              </div>
              ${msTotal > 0 ? `
                <div class="stack" style="gap:5px">
                  ${p.milestones.map((m) => `
                    <label class="row text-sm" style="cursor:pointer;${m.done ? "opacity:.6;text-decoration:line-through" : ""}">
                      <input type="checkbox" ${m.done ? "checked" : ""} data-proj-ms="${escapeHTML(p.id)}|${escapeHTML(m.id)}" />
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

  container.querySelector("#btn-new-proj")?.addEventListener("click", () => openProjectModal());
  container.querySelector("#btn-empty-proj")?.addEventListener("click", () => openProjectModal());
  container.querySelectorAll("[data-pf]").forEach((btn) => {
    btn.addEventListener("click", () => { projFilter = btn.dataset.pf; render(container, ctx); });
  });
  container.querySelectorAll("[data-edit-proj]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = state.projects.find((x) => x.id === btn.dataset.editProj);
      if (p) openProjectModal(p);
    });
  });
  container.querySelectorAll("[data-del-proj]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const p = state.projects.find((x) => x.id === btn.dataset.delProj);
      if (!p) return;
      const ok = await confirmDialog({ title: "Delete Project", message: `Delete "${p.title}"? Linked tasks will remain unlinked.`, confirmText: "Delete", danger: true });
      if (!ok) return;
      store.update((s) => {
        s.projects = s.projects.filter((x) => x.id !== p.id);
        s.tasks.forEach((t) => { if (t.projectId === p.id) t.projectId = ""; });
      }, { recordUndo: true, label: "Delete project" });
      showToast("Project deleted", { type: "info", actionLabel: "Undo", onAction: () => store.undo() });
    });
  });
  container.querySelectorAll("[data-proj-ms]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const [projId, msId] = cb.dataset.projMs.split("|");
      actions.toggleProjectMilestone(projId, msId);
    });
  });
}
