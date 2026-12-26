import { toISODate, formatDisplayDate } from "../utils/date.js";
import { escapeHTML, uid } from "../utils/format.js";
import { icon, renderEmptyState, openModal, confirmDialog, showToast } from "../utils/dom.js";

let jFilter = "all";
let jSearch = "";

export function render(container, ctx) {
  const { state, store, actions } = ctx;
  const today = toISODate();
  const calMode = state.settings.calendar || "gregorian";
  const lang = state.settings.language || "en";

  const entries = state.journal
    .filter((e) => {
      if (jFilter !== "all" && e.type !== jFilter) return false;
      if (jSearch) {
        const hay = `${e.title} ${e.content} ${e.achievements} ${e.reflection} ${(e.tags || []).join(" ")}`.toLowerCase();
        if (!hay.includes(jSearch.toLowerCase())) return false;
      }
      return true;
    })
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.updatedAt || "").localeCompare(a.updatedAt || ""));

  const openEntryModal = (existing = null, defaultType = "daily") => {
    const e = existing || {
      type: defaultType,
      date: today,
      title: "",
      content: "",
      achievements: "",
      reflection: "",
      mood: "good",
      tags: [],
      taskId: "",
      projectId: ""
    };

    openModal({
      title: existing ? "Edit Entry" : "New Journal Entry / Note",
      wide: true,
      confirmText: existing ? "Save Changes" : "Save Entry",
      bodyHTML: `
        <div class="stack">
          <div class="form-grid-3">
            <div class="field"><label>Type</label>
              <select id="mj-type">
                <option value="daily" ${e.type === "daily" ? "selected" : ""}>Daily Journal</option>
                <option value="weekly" ${e.type === "weekly" ? "selected" : ""}>Weekly Review</option>
                <option value="monthly" ${e.type === "monthly" ? "selected" : ""}>Monthly Review</option>
                <option value="note" ${e.type === "note" ? "selected" : ""}>Knowledge Note</option>
              </select>
            </div>
            <div class="field"><label>Date</label><input type="date" id="mj-date" value="${escapeHTML(e.date || today)}" /></div>
            <div class="field"><label>Mood</label>
              <select id="mj-mood">
                <option value="great" ${e.mood === "great" ? "selected" : ""}>Great</option>
                <option value="good" ${e.mood === "good" ? "selected" : ""}>Good</option>
                <option value="neutral" ${e.mood === "neutral" ? "selected" : ""}>Neutral</option>
                <option value="low" ${e.mood === "low" ? "selected" : ""}>Low Energy</option>
              </select>
            </div>
          </div>
          <div class="field"><label>Title *</label><input type="text" id="mj-title" value="${escapeHTML(e.title)}" placeholder="e.g. Daily Reflection or OS Paging Notes" /></div>
          <div class="field"><label>Content / Notes</label><textarea id="mj-content" rows="5" placeholder="Write your thoughts, summaries, or reference notes...">${escapeHTML(e.content || "")}</textarea></div>
          <div class="form-grid-2">
            <div class="field"><label>Wins / Achievements</label><textarea id="mj-ach" rows="2">${escapeHTML(e.achievements || "")}</textarea></div>
            <div class="field"><label>Lessons / Reflections</label><textarea id="mj-ref" rows="2">${escapeHTML(e.reflection || "")}</textarea></div>
          </div>
          <div class="form-grid-3">
            <div class="field"><label>Tags (comma-separated)</label><input type="text" id="mj-tags" value="${escapeHTML((e.tags || []).join(", "))}" placeholder="study, review, idea" /></div>
            <div class="field"><label>Link Task</label>
              <select id="mj-task"><option value="">None</option>${state.tasks.map((t) => `<option value="${escapeHTML(t.id)}" ${e.taskId === t.id ? "selected" : ""}>${escapeHTML(t.title)}</option>`).join("")}</select>
            </div>
            <div class="field"><label>Link Project</label>
              <select id="mj-proj"><option value="">None</option>${state.projects.map((p) => `<option value="${escapeHTML(p.id)}" ${e.projectId === p.id ? "selected" : ""}>${escapeHTML(p.title)}</option>`).join("")}</select>
            </div>
          </div>
        </div>
      `,
      onConfirm: (dlg) => {
        const title = dlg.querySelector("#mj-title").value.trim();
        if (!title) { showToast("Title is required.", { type: "warning" }); return false; }
        const tags = dlg.querySelector("#mj-tags").value.split(",").map((x) => x.trim()).filter(Boolean);
        const payload = {
          type: dlg.querySelector("#mj-type").value,
          date: dlg.querySelector("#mj-date").value || today,
          mood: dlg.querySelector("#mj-mood").value,
          title,
          content: dlg.querySelector("#mj-content").value,
          achievements: dlg.querySelector("#mj-ach").value,
          reflection: dlg.querySelector("#mj-ref").value,
          tags,
          taskId: dlg.querySelector("#mj-task").value,
          projectId: dlg.querySelector("#mj-proj").value,
          updatedAt: new Date().toISOString()
        };
        const id = existing ? existing.id : uid("jrn");
        store.update((s) => {
          if (existing) {
            const target = s.journal.find((x) => x.id === existing.id);
            if (target) Object.assign(target, payload);
          } else {
            s.journal.unshift({ id, ...payload });
          }
        });
        if (!existing) actions.onJournalCreatedReward(id, payload.date);
        return true;
      }
    });
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Journal &amp; Knowledge Base</h1>
        <p>${state.journal.length} total entries · daily reflections, reviews, and linked notes</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-j-note">${icon("plus", 14)} Note</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-j-daily">${icon("pen", 14)} Daily Journal</button>
      </div>
    </div>

    <div class="card mb-2">
      <div class="row-wrap row-between">
        <div class="tabs">
          ${[["all", "All"], ["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["note", "Notes"]]
            .map(([id, lbl]) => `<button type="button" class="tab-btn ${jFilter === id ? "active" : ""}" data-jf="${id}">${lbl}</button>`).join("")}
        </div>
        <div class="search-box">
          ${icon("search", 14)}
          <input type="search" id="j-search" placeholder="Search notes & reflections..." value="${escapeHTML(jSearch)}" />
        </div>
      </div>
    </div>

    ${entries.length === 0 ? `<div class="card">${renderEmptyState({
      iconName: "pen",
      title: "Start your personal log",
      description: "Capture daily wins, weekly reviews, and study notes linked directly to your tasks and projects.",
      actionLabel: "Write First Entry",
      actionAttr: 'id="btn-j-empty"'
    })}</div>` : `
      <div class="grid grid-2">
        ${entries.map((e) => {
          const linkedTask = e.taskId ? state.tasks.find((t) => t.id === e.taskId) : null;
          const linkedProj = e.projectId ? state.projects.find((p) => p.id === e.projectId) : null;
          return `
            <article class="note-card">
              <div class="row-between">
                <div class="row" style="min-width:0">
                  <span class="badge badge-accent">${escapeHTML(e.type)}</span>
                  <h4 class="truncate">${escapeHTML(e.title)}</h4>
                </div>
                <div class="row">
                  <button type="button" class="btn-icon" style="width:26px;height:26px" data-j-edit="${escapeHTML(e.id)}">${icon("edit", 13)}</button>
                  <button type="button" class="btn-icon" style="width:26px;height:26px" data-j-del="${escapeHTML(e.id)}">${icon("trash", 13)}</button>
                </div>
              </div>
              <div class="row-meta">
                <span>${formatDisplayDate(e.date, calMode, lang)}</span>
                <span class="badge">${escapeHTML(e.mood || "good")}</span>
                ${linkedTask ? `<span class="badge badge-info">${escapeHTML(linkedTask.title)}</span>` : ""}
                ${linkedProj ? `<span class="badge">${escapeHTML(linkedProj.title)}</span>` : ""}
              </div>
              ${e.content ? `<div class="note-body">${escapeHTML(e.content)}</div>` : ""}
              ${e.achievements ? `<div class="text-xs text-success"><strong>Wins:</strong> ${escapeHTML(e.achievements)}</div>` : ""}
              ${e.reflection ? `<div class="text-xs text-muted"><strong>Reflection:</strong> ${escapeHTML(e.reflection)}</div>` : ""}
              ${(e.tags || []).length ? `<div class="row-wrap">${e.tags.map((tag) => `<span class="tag">#${escapeHTML(tag)}</span>`).join("")}</div>` : ""}
            </article>
          `;
        }).join("")}
      </div>
    `}
  `;

  container.querySelector("#btn-j-daily")?.addEventListener("click", () => openEntryModal(null, "daily"));
  container.querySelector("#btn-j-note")?.addEventListener("click", () => openEntryModal(null, "note"));
  container.querySelector("#btn-j-empty")?.addEventListener("click", () => openEntryModal(null, "daily"));
  container.querySelectorAll("[data-jf]").forEach((b) => {
    b.addEventListener("click", () => { jFilter = b.dataset.jf; render(container, ctx); });
  });
  container.querySelector("#j-search")?.addEventListener("input", (e) => {
    jSearch = e.target.value;
    render(container, ctx);
    const inp = container.querySelector("#j-search");
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  container.querySelectorAll("[data-j-edit]").forEach((b) => {
    b.addEventListener("click", () => {
      const entry = state.journal.find((x) => x.id === b.dataset.jEdit);
      if (entry) openEntryModal(entry);
    });
  });
  container.querySelectorAll("[data-j-del]").forEach((b) => {
    b.addEventListener("click", async () => {
      const entry = state.journal.find((x) => x.id === b.dataset.jDel);
      if (!entry) return;
      const ok = await confirmDialog({ title: "Delete Entry", message: `Delete "${entry.title}"?`, confirmText: "Delete", danger: true });
      if (!ok) return;
      store.update((s) => { s.journal = s.journal.filter((x) => x.id !== entry.id); }, { recordUndo: true, label: "Delete journal entry" });
    });
  });
}
