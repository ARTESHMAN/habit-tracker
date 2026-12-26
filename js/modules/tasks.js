import { toISODate, diffDaysISO, formatDisplayDate } from "../utils/date.js";
import { escapeHTML, formatHours, formatMinutes, formatRelativeDays, uid } from "../utils/format.js";
import { icon, renderEmptyState, openModal, confirmDialog, showToast } from "../utils/dom.js";
import { PRIORITY_META, TASK_STATUSES } from "../core/constants.js";
import { t } from "../core/i18n.js";

let viewState = {
  mode: "list",      // "list" | "kanban"
  filter: "active",  // "active" | "deadlines" | "done" | "archived" | "all"
  category: "all",
  search: "",
  sort: "smart"
};

export function openTaskEditor(ctx, existingTask = null) {
  const { state, store, actions } = ctx;
  const isEdit = Boolean(existingTask);
  const task = existingTask || {
    title: "",
    status: "todo",
    priority: 2,
    category: "Study",
    projectId: "",
    skillId: "",
    startDate: "",
    dueDate: toISODate(),
    estimatedHours: 2,
    isDeadline: true,
    recurrence: "none",
    notes: "",
    subtasks: [],
    dependencyIds: []
  };

  const otherTasks = state.tasks.filter((x) => !x.archived && (!isEdit || x.id !== task.id));

  openModal({
    title: isEdit ? "Edit Task" : "New Task / Deadline",
    wide: true,
    confirmText: isEdit ? "Save Changes" : "Create Task",
    bodyHTML: `
      <div class="stack">
        <div class="field">
          <label for="mt-title">Title *</label>
          <input type="text" id="mt-title" value="${escapeHTML(task.title)}" placeholder="e.g. OS Lab Report 4" maxlength="140" />
        </div>
        <div class="form-grid-3">
          <div class="field">
            <label for="mt-status">Status</label>
            <select id="mt-status">
              ${TASK_STATUSES.map((s) => `<option value="${s.id}" ${task.status === s.id ? "selected" : ""}>${t(s.labelKey, state.settings.language)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label for="mt-priority">Priority</label>
            <select id="mt-priority">
              <option value="4" ${task.priority === 4 ? "selected" : ""}>P1 · Urgent</option>
              <option value="3" ${task.priority === 3 ? "selected" : ""}>P2 · High</option>
              <option value="2" ${task.priority === 2 ? "selected" : ""}>P3 · Medium</option>
              <option value="1" ${task.priority === 1 ? "selected" : ""}>P4 · Low</option>
            </select>
          </div>
          <div class="field">
            <label for="mt-category">Category</label>
            <input type="text" id="mt-category" value="${escapeHTML(task.category)}" list="task-cats" />
            <datalist id="task-cats">
              <option value="Study"></option>
              <option value="Work"></option>
              <option value="Personal"></option>
              <option value="Project"></option>
              <option value="Health"></option>
            </datalist>
          </div>
        </div>
        <div class="form-grid-3">
          <div class="field">
            <label for="mt-start">Start Date</label>
            <input type="date" id="mt-start" value="${escapeHTML(task.startDate || "")}" />
          </div>
          <div class="field">
            <label for="mt-due">Deadline / Due Date</label>
            <input type="date" id="mt-due" value="${escapeHTML(task.dueDate || "")}" />
          </div>
          <div class="field">
            <label for="mt-hours">Estimated Hours</label>
            <input type="number" id="mt-hours" min="0.5" max="200" step="0.5" value="${Number(task.estimatedHours) || 1}" />
          </div>
        </div>
        <div class="form-grid-3">
          <div class="field">
            <label for="mt-project">Project</label>
            <select id="mt-project">
              <option value="">None</option>
              ${state.projects.filter((p) => p.status !== "archived").map((p) => `<option value="${escapeHTML(p.id)}" ${task.projectId === p.id ? "selected" : ""}>${escapeHTML(p.title)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label for="mt-skill">Linked Skill</label>
            <select id="mt-skill">
              <option value="">None</option>
              ${state.skills.map((s) => `<option value="${escapeHTML(s.id)}" ${task.skillId === s.id ? "selected" : ""}>${escapeHTML(s.name)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <label for="mt-recurrence">Recurrence</label>
            <select id="mt-recurrence">
              <option value="none" ${task.recurrence === "none" ? "selected" : ""}>One-time</option>
              <option value="daily" ${task.recurrence === "daily" ? "selected" : ""}>Daily</option>
              <option value="weekly" ${task.recurrence === "weekly" ? "selected" : ""}>Weekly</option>
              <option value="monthly" ${task.recurrence === "monthly" ? "selected" : ""}>Monthly</option>
            </select>
          </div>
        </div>
        <label class="row text-sm">
          <input type="checkbox" id="mt-deadline" ${task.isDeadline ? "checked" : ""} />
          <span>Mark as Deadline (highlighted in Calendar &amp; Reminders)</span>
        </label>
        ${otherTasks.length ? `
          <div class="field">
            <label for="mt-deps">Depends On (prerequisite task)</label>
            <select id="mt-deps" multiple style="min-height:66px">
              ${otherTasks.map((x) => `<option value="${escapeHTML(x.id)}" ${(task.dependencyIds || []).includes(x.id) ? "selected" : ""}>${escapeHTML(x.title)}</option>`).join("")}
            </select>
          </div>
        ` : ""}
        <div class="field">
          <label for="mt-notes">Notes</label>
          <textarea id="mt-notes" placeholder="Acceptance criteria, links, instructions...">${escapeHTML(task.notes || "")}</textarea>
        </div>
        <div class="field">
          <label>Subtasks (one per line)</label>
          <textarea id="mt-subtasks" placeholder="Read chapter 3&#10;Draft outline&#10;Submit PDF">${escapeHTML((task.subtasks || []).map((s) => s.title).join("\n"))}</textarea>
        </div>
      </div>
    `,
    onConfirm: (dlg) => {
      const title = dlg.querySelector("#mt-title").value.trim();
      if (!title) {
        showToast("Please enter a task title.", { type: "warning" });
        return false;
      }
      const status = dlg.querySelector("#mt-status").value;
      const priority = Number(dlg.querySelector("#mt-priority").value) || 2;
      const category = dlg.querySelector("#mt-category").value.trim() || "Study";
      const startDate = dlg.querySelector("#mt-start").value;
      const dueDate = dlg.querySelector("#mt-due").value;
      const estimatedHours = Math.max(0.5, Number(dlg.querySelector("#mt-hours").value) || 1);
      const projectId = dlg.querySelector("#mt-project").value;
      const skillId = dlg.querySelector("#mt-skill").value;
      const recurrence = dlg.querySelector("#mt-recurrence").value;
      const isDeadline = dlg.querySelector("#mt-deadline").checked;
      const notes = dlg.querySelector("#mt-notes").value;
      const depEl = dlg.querySelector("#mt-deps");
      const dependencyIds = depEl ? [...depEl.selectedOptions].map((o) => o.value) : (task.dependencyIds || []);

      const existingSubMap = new Map((task.subtasks || []).map((s) => [s.title.trim(), s]));
      const subtasks = dlg.querySelector("#mt-subtasks").value
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => existingSubMap.get(line) || { id: uid("sub"), title: line, done: false });

      if (startDate && dueDate && startDate > dueDate) {
        showToast("Start date cannot be after due date.", { type: "warning" });
        return false;
      }

      store.update((s) => {
        if (isEdit) {
          const target = s.tasks.find((x) => x.id === task.id);
          if (target) {
            Object.assign(target, {
              title, status, priority, category, startDate, dueDate, estimatedHours,
              projectId, skillId, recurrence, isDeadline, notes, subtasks, dependencyIds
            });
            if (status === "done" && !target.completedAt) {
              target.completedAt = new Date().toISOString();
            }
          }
        } else {
          s.tasks.push({
            id: uid("task"),
            title, status, priority, category, startDate, dueDate, estimatedHours,
            actualMinutes: 0, projectId, skillId, recurrence, isDeadline, archived: false,
            notes, subtasks, dependencyIds,
            createdAt: new Date().toISOString(),
            completedAt: status === "done" ? new Date().toISOString() : null
          });
        }
      }, { recordUndo: true, label: isEdit ? "Edit task" : "Create task" });

      if (!isEdit) {
        showToast(`Created "${title}"`, { type: "success" });
      } else {
        showToast(`Updated "${title}" (completed sessions preserved)`, { type: "success" });
      }
      if (status === "done" && isEdit && task.status !== "done") {
        actions.onTaskCompletedReward(task.id);
      }
      return true;
    }
  });
}

export function render(container, ctx) {
  const { state, store, actions } = ctx;
  const today = toISODate();
  const lang = state.settings.language || "en";
  const calMode = state.settings.calendar || "gregorian";

  const categories = [...new Set(state.tasks.map((t) => t.category).filter(Boolean))];
  const projectMap = new Map(state.projects.map((p) => [p.id, p]));
  const taskMap = new Map(state.tasks.map((t) => [t.id, t]));

  const filtered = state.tasks.filter((item) => {
    if (viewState.filter === "archived") return item.archived;
    if (item.archived) return false;
    if (viewState.filter === "active" && item.status === "done") return false;
    if (viewState.filter === "done" && item.status !== "done") return false;
    if (viewState.filter === "deadlines" && (!item.isDeadline || item.status === "done")) return false;
    if (viewState.category !== "all" && item.category !== viewState.category) return false;
    if (viewState.search) {
      const q = viewState.search.toLowerCase();
      const hay = `${item.title} ${item.category} ${item.notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (viewState.sort === "date") return (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
    if (viewState.sort === "priority") return (b.priority - a.priority) || (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
    if (viewState.sort === "hours") return (b.estimatedHours - a.estimatedHours);
    // smart: incomplete first, overdue/nearest deadline, then priority
    if ((a.status === "done") !== (b.status === "done")) return a.status === "done" ? 1 : -1;
    const da = a.dueDate || "9999";
    const db = b.dueDate || "9999";
    if (da !== db) return da.localeCompare(db);
    return b.priority - a.priority;
  });

  const renderTaskRow = (item) => {
    const pm = PRIORITY_META[item.priority] || PRIORITY_META[2];
    const diff = item.dueDate ? diffDaysISO(today, item.dueDate) : null;
    const doneSubs = (item.subtasks || []).filter((s) => s.done).length;
    const totalSubs = (item.subtasks || []).length;
    const proj = item.projectId ? projectMap.get(item.projectId) : null;
    const blockedBy = (item.dependencyIds || [])
      .map((id) => taskMap.get(id))
      .filter((d) => d && d.status !== "done");

    return `
      <div class="list-row ${item.status === "done" ? "done" : ""}" data-task-id="${escapeHTML(item.id)}">
        <div class="row-main">
          <span class="priority-bar" style="background:${pm.color}"></span>
          <input type="checkbox" ${item.status === "done" ? "checked" : ""} data-toggle-task="${escapeHTML(item.id)}" aria-label="Toggle task complete" />
          <div style="min-width:0;flex:1">
            <div class="row-title">${escapeHTML(item.title)}</div>
            <div class="row-meta">
              <span class="badge">${pm.short}</span>
              ${item.isDeadline ? `<span class="badge badge-danger">Deadline</span>` : ""}
              <span class="badge">${escapeHTML(item.category)}</span>
              ${proj ? `<span class="badge" style="border-color:${escapeHTML(proj.color)}">${escapeHTML(proj.title)}</span>` : ""}
              ${item.recurrence !== "none" ? `<span class="badge badge-info">${icon("repeat", 10)} ${item.recurrence}</span>` : ""}
              <span>Est ${formatHours(item.estimatedHours)}</span>
              ${item.actualMinutes > 0 ? `<span class="text-accent">Actual ${formatMinutes(item.actualMinutes)}</span>` : ""}
              ${item.dueDate ? `<span class="${diff < 0 && item.status !== "done" ? "text-danger fw-600" : ""}">${formatDisplayDate(item.dueDate, calMode, lang)} (${formatRelativeDays(diff, lang)})</span>` : ""}
              ${totalSubs > 0 ? `<span>Subtasks ${doneSubs}/${totalSubs}</span>` : ""}
              ${blockedBy.length ? `<span class="text-warning">${icon("lock", 11)} Blocked by ${escapeHTML(blockedBy[0].title)}</span>` : ""}
            </div>
            ${totalSubs > 0 ? `
              <div class="row-wrap mt-1">
                ${item.subtasks.map((sub) => `
                  <label class="badge" style="cursor:pointer;${sub.done ? "text-decoration:line-through;opacity:.6" : ""}">
                    <input type="checkbox" style="width:12px;height:12px" ${sub.done ? "checked" : ""} data-toggle-sub="${escapeHTML(item.id)}|${escapeHTML(sub.id)}" />
                    ${escapeHTML(sub.title)}
                  </label>
                `).join("")}
              </div>
            ` : ""}
          </div>
        </div>
        <div class="row">
          <button type="button" class="btn-icon" title="Focus on task" data-focus-task="${escapeHTML(item.id)}">${icon("play", 14)}</button>
          <button type="button" class="btn-icon" title="Edit task" data-edit-task="${escapeHTML(item.id)}">${icon("edit", 14)}</button>
          <button type="button" class="btn-icon" title="${item.archived ? "Restore" : "Archive"}" data-archive-task="${escapeHTML(item.id)}">${icon("archive", 14)}</button>
          <button type="button" class="btn-icon" title="Delete task" data-delete-task="${escapeHTML(item.id)}">${icon("trash", 14)}</button>
        </div>
      </div>
    `;
  };

  const renderKanban = () => {
    return `
      <div class="kanban-board">
        ${TASK_STATUSES.map((col) => {
          const items = filtered.filter((t) => t.status === col.id);
          return `
            <div class="kanban-col" data-kanban-col="${col.id}">
              <div class="kanban-col-header">
                <span>${t(col.labelKey, lang)}</span>
                <span class="badge">${items.length}</span>
              </div>
              ${items.map((item) => {
                const pm = PRIORITY_META[item.priority] || PRIORITY_META[2];
                return `
                  <div class="kanban-card" draggable="true" data-drag-task="${escapeHTML(item.id)}">
                    <div class="row-between">
                      <span class="badge" style="color:${pm.color};border-color:${pm.color}">${pm.short}</span>
                      <button type="button" class="btn-icon" style="width:24px;height:24px" data-edit-task="${escapeHTML(item.id)}">${icon("edit", 12)}</button>
                    </div>
                    <div class="fw-500 text-sm">${escapeHTML(item.title)}</div>
                    <div class="row-meta">
                      <span>${formatHours(item.estimatedHours)}</span>
                      ${item.dueDate ? `<span>${item.dueDate.slice(5)}</span>` : ""}
                      ${item.isDeadline ? `<span class="text-danger">Due</span>` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
              ${items.length === 0 ? `<div class="text-xs text-muted" style="padding:12px 6px;text-align:center">Drop tasks here</div>` : ""}
            </div>
          `;
        }).join("")}
      </div>
    `;
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Tasks &amp; Deadlines</h1>
        <p>${state.tasks.filter((x) => !x.archived && x.status !== "done").length} active • ${state.tasks.filter((x) => !x.archived && x.isDeadline && x.status !== "done").length} deadlines • ${state.tasks.filter((x) => x.status === "done").length} completed</p>
      </div>
      <div class="page-actions">
        <div class="tabs">
          <button type="button" class="tab-btn ${viewState.mode === "list" ? "active" : ""}" data-task-mode="list">List</button>
          <button type="button" class="tab-btn ${viewState.mode === "kanban" ? "active" : ""}" data-task-mode="kanban">Kanban</button>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-tasks-plan">${icon("sparkles", 14)} Auto-Plan</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-tasks-add">${icon("plus", 14)} New Task</button>
      </div>
    </div>

    <div class="card mb-2">
      <div class="row-wrap row-between">
        <div class="tabs">
          ${[["active", "Active"], ["deadlines", "Deadlines"], ["done", "Completed"], ["archived", "Archived"], ["all", "All"]]
            .map(([id, lbl]) => `<button type="button" class="tab-btn ${viewState.filter === id ? "active" : ""}" data-task-filter="${id}">${lbl}</button>`).join("")}
        </div>
        <div class="row-wrap">
          <div class="search-box">
            ${icon("search", 14)}
            <input type="search" id="task-search" placeholder="Search tasks..." value="${escapeHTML(viewState.search)}" />
          </div>
          <select id="task-cat-filter" style="width:auto">
            <option value="all">All Categories</option>
            ${categories.map((c) => `<option value="${escapeHTML(c)}" ${viewState.category === c ? "selected" : ""}>${escapeHTML(c)}</option>`).join("")}
          </select>
          <select id="task-sort" style="width:auto">
            <option value="smart" ${viewState.sort === "smart" ? "selected" : ""}>Sort: Smart</option>
            <option value="date" ${viewState.sort === "date" ? "selected" : ""}>Sort: Due Date</option>
            <option value="priority" ${viewState.sort === "priority" ? "selected" : ""}>Sort: Priority</option>
            <option value="hours" ${viewState.sort === "hours" ? "selected" : ""}>Sort: Workload</option>
          </select>
        </div>
      </div>
    </div>

    ${viewState.mode === "kanban"
      ? renderKanban()
      : (filtered.length === 0
        ? `<div class="card">${renderEmptyState({
          iconName: "check-square",
          title: "No matching tasks",
          description: "Add a new task or deadline, or adjust your search and filter criteria.",
          actionLabel: "Create Task",
          actionAttr: 'id="btn-tasks-empty-add"'
        })}</div>`
        : `<div class="card"><div class="stack" style="gap:8px">${filtered.map(renderTaskRow).join("")}</div></div>`)}
  `;

  // Wire controls
  container.querySelector("#btn-tasks-add")?.addEventListener("click", () => openTaskEditor(ctx));
  container.querySelector("#btn-tasks-empty-add")?.addEventListener("click", () => openTaskEditor(ctx));
  container.querySelector("#btn-tasks-plan")?.addEventListener("click", () => actions.runSmartPlanner());

  container.querySelectorAll("[data-task-mode]").forEach((btn) => {
    btn.addEventListener("click", () => { viewState.mode = btn.dataset.taskMode; render(container, ctx); });
  });
  container.querySelectorAll("[data-task-filter]").forEach((btn) => {
    btn.addEventListener("click", () => { viewState.filter = btn.dataset.taskFilter; render(container, ctx); });
  });
  container.querySelector("#task-cat-filter")?.addEventListener("change", (e) => {
    viewState.category = e.target.value; render(container, ctx);
  });
  container.querySelector("#task-sort")?.addEventListener("change", (e) => {
    viewState.sort = e.target.value; render(container, ctx);
  });
  container.querySelector("#task-search")?.addEventListener("input", (e) => {
    viewState.search = e.target.value;
    render(container, ctx);
    const input = container.querySelector("#task-search");
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  });

  // Item actions
  container.querySelectorAll("[data-toggle-task]").forEach((cb) => {
    cb.addEventListener("change", () => actions.completeTask(cb.dataset.toggleTask));
  });
  container.querySelectorAll("[data-toggle-sub]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const [taskId, subId] = cb.dataset.toggleSub.split("|");
      actions.toggleSubtask(taskId, subId);
    });
  });
  container.querySelectorAll("[data-edit-task]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const existing = state.tasks.find((x) => x.id === btn.dataset.editTask);
      if (existing) openTaskEditor(ctx, existing);
    });
  });
  container.querySelectorAll("[data-focus-task]").forEach((btn) => {
    btn.addEventListener("click", () => {
      actions.setFocusTask(btn.dataset.focusTask);
      ctx.navigate("focus");
    });
  });
  container.querySelectorAll("[data-archive-task]").forEach((btn) => {
    btn.addEventListener("click", () => {
      store.update((s) => {
        const item = s.tasks.find((x) => x.id === btn.dataset.archiveTask);
        if (item) item.archived = !item.archived;
      }, { recordUndo: true, label: "Archive task" });
    });
  });
  container.querySelectorAll("[data-delete-task]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const item = state.tasks.find((x) => x.id === btn.dataset.deleteTask);
      if (!item) return;
      const ok = await confirmDialog({
        title: "Delete Task",
        message: `Delete "${item.title}"? Completed study history stays safe unless removed manually.`,
        confirmText: "Delete",
        danger: true
      });
      if (!ok) return;
      store.update((s) => {
        s.tasks = s.tasks.filter((x) => x.id !== item.id);
      }, { recordUndo: true, label: "Delete task" });
      showToast(`Deleted "${item.title}"`, {
        type: "info",
        actionLabel: "Undo",
        onAction: () => store.undo()
      });
    });
  });

  // Kanban Drag & Drop
  let draggedId = null;
  container.querySelectorAll("[data-drag-task]").forEach((card) => {
    card.addEventListener("dragstart", () => {
      draggedId = card.dataset.dragTask;
      card.classList.add("dragging");
    });
    card.addEventListener("dragend", () => card.classList.remove("dragging"));
  });

  container.querySelectorAll("[data-kanban-col]").forEach((col) => {
    col.addEventListener("dragover", (e) => {
      e.preventDefault();
      col.classList.add("drag-over");
    });
    col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
    col.addEventListener("drop", (e) => {
      e.preventDefault();
      col.classList.remove("drag-over");
      const newStatus = col.dataset.kanbanCol;
      if (!draggedId || !newStatus) return;
      const wasDone = state.tasks.find((t) => t.id === draggedId)?.status === "done";
      store.update((s) => {
        const task = s.tasks.find((t) => t.id === draggedId);
        if (task) {
          task.status = newStatus;
          if (newStatus === "done" && !task.completedAt) task.completedAt = new Date().toISOString();
        }
      }, { recordUndo: true, label: "Move task" });
      if (newStatus === "done" && !wasDone) actions.onTaskCompletedReward(draggedId);
    });
  });
}
