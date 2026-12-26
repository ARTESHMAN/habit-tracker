import { escapeHTML, formatMinutes, safeParseURL, uid } from "../utils/format.js";
import { icon, renderEmptyState, openModal, confirmDialog, showToast } from "../utils/dom.js";
import { getSkillLevelInfo } from "../engine/rpg.js";

export function render(container, ctx) {
  const { state, store } = ctx;

  const openSkillModal = (existing = null) => {
    const sk = existing || { name: "", category: "Engineering", targetLevel: 10, color: "#8b5cf6", prerequisites: [], roadmap: [], resources: [], notes: "" };
    const others = state.skills.filter((x) => !existing || x.id !== existing.id);

    openModal({
      title: existing ? "Edit Skill" : "New Skill",
      wide: true,
      confirmText: existing ? "Save Skill" : "Add Skill",
      bodyHTML: `
        <div class="stack">
          <div class="form-grid-3">
            <div class="field"><label>Skill Name *</label><input type="text" id="ms-name" value="${escapeHTML(sk.name)}" placeholder="e.g. Algorithms" /></div>
            <div class="field"><label>Category</label><input type="text" id="ms-cat" value="${escapeHTML(sk.category)}" /></div>
            <div class="field"><label>Target Level</label><input type="number" id="ms-target" min="2" max="100" value="${Number(sk.targetLevel) || 10}" /></div>
          </div>
          ${others.length ? `
            <div class="field"><label>Prerequisites</label>
              <select id="ms-pre" multiple style="min-height:60px">
                ${others.map((o) => `<option value="${escapeHTML(o.id)}" ${(sk.prerequisites || []).includes(o.id) ? "selected" : ""}>${escapeHTML(o.name)}</option>`).join("")}
              </select>
            </div>
          ` : ""}
          <div class="field"><label>Learning Roadmap Steps (one per line)</label>
            <textarea id="ms-road" placeholder="Core syntax&#10;Data structures&#10;Build 2 projects">${escapeHTML((sk.roadmap || []).map((r) => r.title).join("\n"))}</textarea>
          </div>
          <div class="field"><label>Resources (one per line: Title | https://url)</label>
            <textarea id="ms-res" placeholder="MIT OpenCourseWare | https://ocw.mit.edu">${escapeHTML((sk.resources || []).map((r) => `${r.title}${r.url ? " | " + r.url : ""}`).join("\n"))}</textarea>
          </div>
          <div class="field"><label>Color</label><input type="color" id="ms-color" value="${escapeHTML(sk.color || "#8b5cf6")}" style="height:36px;padding:3px" /></div>
          <div class="field"><label>Notes</label><textarea id="ms-notes">${escapeHTML(sk.notes || "")}</textarea></div>
        </div>
      `,
      onConfirm: (dlg) => {
        const name = dlg.querySelector("#ms-name").value.trim();
        if (!name) { showToast("Skill name required.", { type: "warning" }); return false; }
        const oldRoad = new Map((sk.roadmap || []).map((r) => [r.title.trim(), r]));
        const roadmap = dlg.querySelector("#ms-road").value.split("\n").map((x) => x.trim()).filter(Boolean)
          .map((line) => oldRoad.get(line) || { id: uid("rm"), title: line, done: false });
        const resources = dlg.querySelector("#ms-res").value.split("\n").map((x) => x.trim()).filter(Boolean)
          .map((line) => {
            const [tPart, uPart] = line.split("|").map((p) => p.trim());
            return { title: tPart, url: safeParseURL(uPart || "") };
          });
        const preEl = dlg.querySelector("#ms-pre");
        const prerequisites = preEl ? [...preEl.selectedOptions].map((o) => o.value) : (sk.prerequisites || []);

        const payload = {
          name,
          category: dlg.querySelector("#ms-cat").value.trim() || "General",
          targetLevel: Math.max(2, Number(dlg.querySelector("#ms-target").value) || 10),
          color: dlg.querySelector("#ms-color").value,
          prerequisites, roadmap, resources,
          notes: dlg.querySelector("#ms-notes").value
        };

        store.update((s) => {
          if (existing) {
            const t = s.skills.find((x) => x.id === existing.id);
            if (t) Object.assign(t, payload);
          } else {
            s.skills.push({ id: uid("sk"), ...payload, xp: 0, studyMinutes: 0 });
          }
        });
        return true;
      }
    });
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Skills &amp; Learning</h1>
        <p>${state.skills.length} skill(s) tracked with XP levels, prerequisites, roadmaps, and resources</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary btn-sm" id="btn-new-skill">${icon("plus", 14)} New Skill</button>
      </div>
    </div>

    ${state.skills.length === 0 ? `<div class="card">${renderEmptyState({
      iconName: "book",
      title: "Build your Skill Tree",
      description: "Create custom skills, link them to tasks and habits, and level up automatically as you complete work.",
      actionLabel: "Add First Skill",
      actionAttr: 'id="btn-empty-skill"'
    })}</div>` : `
      <div class="grid grid-2">
        ${state.skills.map((sk) => {
          const info = getSkillLevelInfo(sk.xp);
          const linkedTasks = state.tasks.filter((t) => t.skillId === sk.id);
          const linkedMin = linkedTasks.reduce((s, t) => s + (Number(t.actualMinutes) || 0), 0) + (Number(sk.studyMinutes) || 0);
          const preNames = (sk.prerequisites || []).map((id) => state.skills.find((x) => x.id === id)?.name).filter(Boolean);
          const roadDone = (sk.roadmap || []).filter((r) => r.done).length;

          return `
            <article class="card">
              <div class="card-header">
                <div class="row">
                  <span style="width:10px;height:10px;border-radius:50%;background:${escapeHTML(sk.color)}"></span>
                  <h3>${escapeHTML(sk.name)}</h3>
                  <span class="badge badge-accent">Lv. ${info.level}/${sk.targetLevel}</span>
                </div>
                <div class="row">
                  <button type="button" class="btn-icon" data-edit-sk="${escapeHTML(sk.id)}">${icon("edit", 14)}</button>
                  <button type="button" class="btn-icon" data-del-sk="${escapeHTML(sk.id)}">${icon("trash", 14)}</button>
                </div>
              </div>
              <div class="row-wrap text-xs text-muted">
                <span class="badge">${escapeHTML(sk.category)}</span>
                <span class="badge">${info.xp} XP</span>
                <span class="badge badge-info">${formatMinutes(linkedMin)} studied</span>
                <span class="badge">${linkedTasks.length} linked task(s)</span>
                ${preNames.length ? `<span class="badge badge-warning">Req: ${escapeHTML(preNames.join(", "))}</span>` : ""}
              </div>
              <div>
                <div class="row-between text-xs text-muted mb-1"><span>Level ${info.level} → ${info.level + 1}</span><span>${info.pct}%</span></div>
                <div class="progress-bar"><div class="progress-fill" style="width:${info.pct}%;background:${escapeHTML(sk.color)}"></div></div>
              </div>
              ${(sk.roadmap || []).length ? `
                <div class="stack" style="gap:4px">
                  <span class="text-xs text-muted fw-600">Roadmap (${roadDone}/${sk.roadmap.length})</span>
                  ${sk.roadmap.map((r) => `
                    <label class="row text-sm" style="cursor:pointer;${r.done ? "opacity:.6;text-decoration:line-through" : ""}">
                      <input type="checkbox" ${r.done ? "checked" : ""} data-sk-rm="${escapeHTML(sk.id)}|${escapeHTML(r.id)}" />
                      <span>${escapeHTML(r.title)}</span>
                    </label>
                  `).join("")}
                </div>
              ` : ""}
              ${(sk.resources || []).length ? `
                <div class="row-wrap">
                  ${sk.resources.map((r) => r.url
                    ? `<a href="${escapeHTML(r.url)}" target="_blank" rel="noopener noreferrer" class="badge badge-info">${escapeHTML(r.title)} ↗</a>`
                    : `<span class="badge">${escapeHTML(r.title)}</span>`).join("")}
                </div>
              ` : ""}
            </article>
          `;
        }).join("")}
      </div>
    `}
  `;

  container.querySelector("#btn-new-skill")?.addEventListener("click", () => openSkillModal());
  container.querySelector("#btn-empty-skill")?.addEventListener("click", () => openSkillModal());
  container.querySelectorAll("[data-edit-sk]").forEach((b) => {
    b.addEventListener("click", () => {
      const sk = state.skills.find((x) => x.id === b.dataset.editSk);
      if (sk) openSkillModal(sk);
    });
  });
  container.querySelectorAll("[data-del-sk]").forEach((b) => {
    b.addEventListener("click", async () => {
      const sk = state.skills.find((x) => x.id === b.dataset.delSk);
      if (!sk) return;
      const ok = await confirmDialog({ title: "Delete Skill", message: `Delete "${sk.name}"?`, confirmText: "Delete", danger: true });
      if (!ok) return;
      store.update((s) => { s.skills = s.skills.filter((x) => x.id !== sk.id); }, { recordUndo: true, label: "Delete skill" });
    });
  });
  container.querySelectorAll("[data-sk-rm]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const [skId, rmId] = cb.dataset.skRm.split("|");
      store.update((s) => {
        const sk = s.skills.find((x) => x.id === skId);
        const rm = sk?.roadmap?.find((x) => x.id === rmId);
        if (rm) rm.done = cb.checked;
      });
    });
  });
}
