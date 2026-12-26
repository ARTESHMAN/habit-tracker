import {
  toISODate,
  addDaysISO,
  getWeekStartISO,
  getWeekdayShort,
  getWeekday,
  formatDisplayDate,
  isoToJalali,
  jalaliToISO,
  jalaliMonthLength,
  getJalaliMonthName,
  getGregorianMonthName
} from "../utils/date.js";
import { escapeHTML, formatHours, uid } from "../utils/format.js";
import { icon, openModal, showToast } from "../utils/dom.js";
import { doesEventOccurOnDate, getAvailableUnitsForDate } from "../engine/planner.js";
import { exportCalendarICS } from "../services/export.js";

let calState = {
  view: "month",       // "month" | "week" | "day"
  cursorISO: toISODate(),
  selectedISO: toISODate(),
  filters: { deadlines: true, sessions: true, events: true, habits: true }
};

export function render(container, ctx) {
  const { state, store, actions } = ctx;
  const today = toISODate();
  const lang = state.settings.language || "en";
  const calMode = state.settings.calendar || "gregorian";
  const weekStart = Number(state.settings.weekStartsOn ?? (calMode === "jalali" ? 6 : 1));

  const getItemsForDate = (dateISO) => {
    const deadlines = calState.filters.deadlines
      ? state.tasks.filter((t) => !t.archived && t.dueDate === dateISO)
      : [];
    const sessions = calState.filters.sessions
      ? state.sessions.filter((s) => s.date === dateISO)
      : [];
    const events = calState.filters.events
      ? state.events.filter((e) => doesEventOccurOnDate(e, dateISO))
      : [];
    const habitsDone = calState.filters.habits
      ? state.habits.filter((h) => (h.completedDates || []).includes(dateISO))
      : [];
    return { deadlines, sessions, events, habitsDone };
  };

  // Compute header title + month cells supporting BOTH Gregorian & Jalali natively!
  let headerTitle = "";
  let gridCells = [];

  if (calState.view === "month") {
    if (calMode === "jalali") {
      const jCur = isoToJalali(calState.cursorISO);
      headerTitle = `${getJalaliMonthName(jCur.jm, lang)} ${jCur.jy}`;
      const firstISO = jalaliToISO(jCur.jy, jCur.jm, 1);
      const len = jalaliMonthLength(jCur.jy, jCur.jm);
      const firstWd = getWeekday(firstISO);
      const offset = (firstWd - weekStart + 7) % 7;
      for (let i = 0; i < offset; i++) {
        gridCells.push({ iso: addDaysISO(firstISO, i - offset), inMonth: false });
      }
      for (let d = 1; d <= len; d++) {
        gridCells.push({ iso: jalaliToISO(jCur.jy, jCur.jm, d), inMonth: true });
      }
      while (gridCells.length % 7 !== 0) {
        const last = gridCells[gridCells.length - 1].iso;
        gridCells.push({ iso: addDaysISO(last, 1), inMonth: false });
      }
    } else {
      const [gy, gm] = calState.cursorISO.split("-").map(Number);
      headerTitle = `${getGregorianMonthName(gm)} ${gy}`;
      const firstISO = `${gy}-${String(gm).padStart(2, "0")}-01`;
      const daysInMonth = new Date(gy, gm, 0).getDate();
      const firstWd = getWeekday(firstISO);
      const offset = (firstWd - weekStart + 7) % 7;
      for (let i = 0; i < offset; i++) {
        gridCells.push({ iso: addDaysISO(firstISO, i - offset), inMonth: false });
      }
      for (let d = 1; d <= daysInMonth; d++) {
        gridCells.push({ iso: `${gy}-${String(gm).padStart(2, "0")}-${String(d).padStart(2, "0")}`, inMonth: true });
      }
      while (gridCells.length % 7 !== 0) {
        const last = gridCells[gridCells.length - 1].iso;
        gridCells.push({ iso: addDaysISO(last, 1), inMonth: false });
      }
    }
  } else if (calState.view === "week") {
    const startISO = getWeekStartISO(calState.cursorISO, weekStart);
    headerTitle = `${formatDisplayDate(startISO, calMode, lang)} – ${formatDisplayDate(addDaysISO(startISO, 6), calMode, lang)}`;
    for (let i = 0; i < 7; i++) {
      gridCells.push({ iso: addDaysISO(startISO, i), inMonth: true });
    }
  } else {
    headerTitle = formatDisplayDate(calState.cursorISO, calMode, lang);
  }

  const weekdayHeaders = [];
  for (let i = 0; i < 7; i++) {
    weekdayHeaders.push(getWeekdayShort((weekStart + i) % 7, lang));
  }

  const renderCell = (cell) => {
    const iso = cell.iso;
    const items = getItemsForDate(iso);
    const j = isoToJalali(iso);
    const gDay = Number(iso.slice(8, 10));
    const primaryNum = calMode === "jalali" ? j.jd : gDay;
    const altNum = calMode === "jalali" ? gDay : j.jd;
    const capHrs = getAvailableUnitsForDate({
      dateISO: iso,
      dailyCapacity: state.dailyCapacity,
      weekdayCapacity: state.weekdayCapacity,
      events: state.events
    }) / 2;

    const chips = [
      ...items.events.map((e) => `<div class="cal-chip event" title="${escapeHTML(e.title)}">${escapeHTML(e.startTime)} ${escapeHTML(e.title)}</div>`),
      ...items.deadlines.map((t) => `<div class="cal-chip deadline" draggable="true" data-cal-drag="task|${escapeHTML(t.id)}" title="Due: ${escapeHTML(t.title)}">${escapeHTML(t.title)}</div>`),
      ...items.sessions.map((s) => `<div class="cal-chip session ${s.done ? "done" : ""}" draggable="true" data-cal-drag="ses|${escapeHTML(s.id)}" title="${escapeHTML(s.title)}">${escapeHTML(s.title)}</div>`)
    ];
    const maxChips = calState.view === "week" ? 8 : 3;
    const shown = chips.slice(0, maxChips);
    const extra = chips.length - shown.length;

    const dots = [
      ...items.deadlines.slice(0, 2).map(() => `<span class="cal-dot deadline"></span>`),
      ...items.sessions.slice(0, 2).map(() => `<span class="cal-dot session"></span>`),
      ...items.events.slice(0, 2).map(() => `<span class="cal-dot event"></span>`),
      ...(items.habitsDone.length ? [`<span class="cal-dot habit"></span>`] : [])
    ].slice(0, 5);

    return `
      <div class="cal-cell ${cell.inMonth ? "" : "other-month"} ${iso === today ? "today" : ""} ${iso === calState.selectedISO ? "selected" : ""}" data-cal-date="${iso}" style="${calState.view === "week" ? "min-height:220px" : ""}">
        <div class="cal-cell-top">
          <span class="cal-day-num">${primaryNum}</span>
          <span class="cal-sub-num">${altNum} · ${formatHours(capHrs)}</span>
        </div>
        <div class="cal-chips-desktop">
          ${shown.join("")}
          ${extra > 0 ? `<div class="text-xs text-muted">+${extra} more</div>` : ""}
          ${items.habitsDone.length ? `<div class="cal-chip habit">${items.habitsDone.length} habit(s)</div>` : ""}
        </div>
        ${dots.length ? `<div class="cal-dots">${dots.join("")}</div>` : ""}
      </div>
    `;
  };

  const sel = calState.selectedISO;
  const selItems = getItemsForDate(sel);
  const selCap = getAvailableUnitsForDate({
    dateISO: sel,
    dailyCapacity: state.dailyCapacity,
    weekdayCapacity: state.weekdayCapacity,
    events: state.events
  }) / 2;

  const openEventModal = (dateISO = sel) => {
    openModal({
      title: "Add Calendar Event",
      bodyHTML: `
        <div class="stack">
          <div class="field"><label>Event Title *</label><input type="text" id="ev-title" placeholder="e.g. Algorithms Lecture" /></div>
          <div class="form-grid-3">
            <div class="field"><label>Date</label><input type="date" id="ev-date" value="${dateISO}" /></div>
            <div class="field"><label>Start</label><input type="time" id="ev-start" value="10:00" /></div>
            <div class="field"><label>End</label><input type="time" id="ev-end" value="11:30" /></div>
          </div>
          <div class="field"><label>Recurrence</label>
            <select id="ev-rec">
              <option value="none">One-time</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
          <label class="row text-sm"><input type="checkbox" id="ev-block" checked /><span>Block this time in Smart Planner</span></label>
          <div class="field"><label>Notes</label><textarea id="ev-notes"></textarea></div>
        </div>
      `,
      confirmText: "Add Event",
      onConfirm: (dlg) => {
        const title = dlg.querySelector("#ev-title").value.trim();
        if (!title) { showToast("Event title is required.", { type: "warning" }); return false; }
        store.update((s) => {
          s.events.push({
            id: uid("ev"),
            title,
            date: dlg.querySelector("#ev-date").value || dateISO,
            startTime: dlg.querySelector("#ev-start").value || "10:00",
            endTime: dlg.querySelector("#ev-end").value || "11:00",
            recurrence: dlg.querySelector("#ev-rec").value,
            blocksPlanner: dlg.querySelector("#ev-block").checked,
            color: "#6366f1",
            notes: dlg.querySelector("#ev-notes").value
          });
        });
        showToast(`Event "${title}" added`, { type: "success" });
        return true;
      }
    });
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Calendar</h1>
        <p>${headerTitle} · Drag tasks or sessions to any day to reschedule</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-ghost btn-sm" id="cal-toggle-mode">${calMode === "jalali" ? "Switch to Gregorian" : "Switch to Jalali"}</button>
        <button type="button" class="btn btn-secondary btn-sm" id="cal-add-event">${icon("plus", 14)} Event</button>
        <button type="button" class="btn btn-secondary btn-sm" id="cal-export-ics">${icon("download", 14)} Export .ics</button>
      </div>
    </div>

    <div class="card mb-2">
      <div class="row-wrap row-between cal-toolbar">
        <div class="row cal-toolbar-nav">
          <button type="button" class="btn-icon" id="cal-prev">${icon("chevron-left", 16)}</button>
          <button type="button" class="btn btn-ghost btn-sm" id="cal-today">Today</button>
          <button type="button" class="btn-icon" id="cal-next">${icon("chevron-right", 16)}</button>
          <strong class="text-sm cal-month-label">${headerTitle}</strong>
        </div>

        <div class="row-wrap cal-toolbar-filters">
          <div class="tabs">
            ${["month", "week", "day"].map((v) => `<button type="button" class="tab-btn ${calState.view === v ? "active" : ""}" data-cal-view="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join("")}
          </div>
          <div class="row-wrap cal-filter-group">
            ${Object.entries({ deadlines: "Deadlines", sessions: "Sessions", events: "Events", habits: "Habits" }).map(([k, lbl]) => `
              <button type="button" class="btn btn-sm ${calState.filters[k] ? "btn-secondary" : "btn-ghost"}" style="padding:4px 9px;font-size:0.72rem;${calState.filters[k] ? "border-color:var(--accent-border);color:var(--text)" : "opacity:.55"}" data-cal-filter-btn="${k}">
                ${lbl}
              </button>
            `).join("")}
          </div>
        </div>
      </div>
    </div>

    <div class="grid grid-asymmetric">
      <section class="card">
        ${calState.view === "day" ? `
          <div class="stack">
            <h3>${formatDisplayDate(sel, calMode, lang)} <span class="text-muted text-sm">(${formatDisplayDate(sel, calMode === "jalali" ? "gregorian" : "jalali", lang)})</span></h3>
            <p class="text-sm text-muted">Available capacity: <strong>${formatHours(selCap)}</strong></p>
            ${selItems.events.map((e) => `<div class="list-row"><div class="row-main"><span class="badge badge-accent">${escapeHTML(e.startTime)}–${escapeHTML(e.endTime)}</span><span>${escapeHTML(e.title)}</span></div><button type="button" class="btn-icon" data-del-ev="${escapeHTML(e.id)}">${icon("trash", 13)}</button></div>`).join("")}
            ${selItems.deadlines.map((t) => `<div class="list-row"><div class="row-main"><span class="badge badge-danger">Deadline</span><span>${escapeHTML(t.title)}</span></div><span class="text-xs text-muted">${formatHours(t.estimatedHours)}</span></div>`).join("")}
            ${selItems.sessions.map((s) => `<div class="list-row ${s.done ? "done" : ""}"><div class="row-main"><input type="checkbox" ${s.done ? "checked" : ""} data-cal-toggle-ses="${escapeHTML(s.id)}" /><span>${escapeHTML(s.title)} ${s.startTime ? `(${s.startTime}–${s.endTime})` : ""}</span></div><span class="badge">${formatHours(s.hours)}</span></div>`).join("")}
            ${!selItems.events.length && !selItems.deadlines.length && !selItems.sessions.length ? `<p class="text-sm text-muted">Nothing scheduled for this day.</p>` : ""}
          </div>
        ` : `
          <div class="cal-weekdays">${weekdayHeaders.map((w) => `<div>${w}</div>`).join("")}</div>
          <div class="cal-grid">${gridCells.map(renderCell).join("")}</div>
        `}
      </section>

      <aside class="card">
        <div class="card-header">
          <div>
            <h3>${formatDisplayDate(sel, calMode, lang)}</h3>
            <p class="text-xs text-muted">${formatDisplayDate(sel, calMode === "jalali" ? "gregorian" : "jalali", lang)}</p>
          </div>
          <span class="badge badge-info">${formatHours(selCap)} free</span>
        </div>

        <form id="cal-cap-form" class="row">
          <input type="number" id="cal-cap-val" min="0" max="24" step="0.5" placeholder="Override hours" value="${state.dailyCapacity[sel] ?? ""}" />
          <button type="submit" class="btn btn-secondary btn-sm">Set</button>
        </form>

        <div class="stack" style="gap:7px">
          ${selItems.events.map((e) => `
            <div class="list-row">
              <div><div class="row-title">${escapeHTML(e.title)}</div><div class="row-meta">${escapeHTML(e.startTime)}–${escapeHTML(e.endTime)} · ${e.recurrence}</div></div>
              <button type="button" class="btn-icon" data-del-ev="${escapeHTML(e.id)}">${icon("trash", 12)}</button>
            </div>
          `).join("")}
          ${selItems.deadlines.map((t) => `
            <div class="list-row">
              <div><div class="row-title">${escapeHTML(t.title)}</div><div class="row-meta"><span class="badge badge-danger">Deadline</span><span>${formatHours(t.estimatedHours)}</span></div></div>
            </div>
          `).join("")}
          ${selItems.sessions.map((s) => `
            <div class="list-row ${s.done ? "done" : ""}">
              <div class="row-main">
                <input type="checkbox" ${s.done ? "checked" : ""} data-cal-toggle-ses="${escapeHTML(s.id)}" />
                <div><div class="row-title">${escapeHTML(s.title)}</div><div class="row-meta">${s.startTime ? `${s.startTime}–${s.endTime} · ` : ""}${formatHours(s.hours)}</div></div>
              </div>
            </div>
          `).join("")}
          ${selItems.habitsDone.length ? `<div class="text-xs text-muted">Completed habits: ${selItems.habitsDone.map((h) => escapeHTML(h.title)).join(", ")}</div>` : ""}
          ${!selItems.events.length && !selItems.deadlines.length && !selItems.sessions.length && !selItems.habitsDone.length ? `<p class="text-sm text-muted">Click any date to inspect or drag items here.</p>` : ""}
        </div>

        <button type="button" class="btn btn-ghost btn-sm" id="cal-ins-add-ev">${icon("plus", 13)} Add Event on ${sel}</button>
      </aside>
    </div>
  `;

  // Navigation
  const shiftCursor = (dir) => {
    if (calState.view === "day") {
      calState.cursorISO = addDaysISO(calState.cursorISO, dir);
      calState.selectedISO = calState.cursorISO;
    } else if (calState.view === "week") {
      calState.cursorISO = addDaysISO(calState.cursorISO, dir * 7);
    } else if (calMode === "jalali") {
      const j = isoToJalali(calState.cursorISO);
      let ny = j.jy, nm = j.jm + dir;
      if (nm > 12) { nm = 1; ny++; }
      if (nm < 1) { nm = 12; ny--; }
      calState.cursorISO = jalaliToISO(ny, nm, 1);
    } else {
      const [gy, gm] = calState.cursorISO.split("-").map(Number);
      const d = new Date(gy, gm - 1 + dir, 1);
      calState.cursorISO = toISODate(d);
    }
    render(container, ctx);
  };

  container.querySelector("#cal-prev")?.addEventListener("click", () => shiftCursor(-1));
  container.querySelector("#cal-next")?.addEventListener("click", () => shiftCursor(1));
  container.querySelector("#cal-today")?.addEventListener("click", () => {
    calState.cursorISO = today;
    calState.selectedISO = today;
    render(container, ctx);
  });
  container.querySelector("#cal-toggle-mode")?.addEventListener("click", () => {
    store.update((s) => {
      s.settings.calendar = s.settings.calendar === "jalali" ? "gregorian" : "jalali";
    });
  });
  container.querySelector("#cal-add-event")?.addEventListener("click", () => openEventModal(sel));
  container.querySelector("#cal-ins-add-ev")?.addEventListener("click", () => openEventModal(sel));
  container.querySelector("#cal-export-ics")?.addEventListener("click", () => {
    const file = exportCalendarICS(state);
    showToast(`Exported ${file}`, { type: "success" });
  });
  container.querySelectorAll("[data-cal-view]").forEach((b) => {
    b.addEventListener("click", () => { calState.view = b.dataset.calView; render(container, ctx); });
  });
  container.querySelectorAll("[data-cal-filter-btn]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.calFilterBtn;
      calState.filters[key] = !calState.filters[key];
      render(container, ctx);
    });
  });
  container.querySelectorAll("[data-cal-date]").forEach((cell) => {
    cell.addEventListener("click", () => {
      calState.selectedISO = cell.dataset.calDate;
      calState.cursorISO = cell.dataset.calDate;
      render(container, ctx);
    });
  });
  container.querySelectorAll("[data-cal-toggle-ses]").forEach((cb) => {
    cb.addEventListener("change", () => actions.toggleSession(cb.dataset.calToggleSes));
  });
  container.querySelectorAll("[data-del-ev]").forEach((b) => {
    b.addEventListener("click", () => {
      store.update((s) => { s.events = s.events.filter((e) => e.id !== b.dataset.delEv); }, { recordUndo: true, label: "Delete event" });
    });
  });
  container.querySelector("#cal-cap-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = container.querySelector("#cal-cap-val").value;
    store.update((s) => {
      if (raw === "") delete s.dailyCapacity[sel];
      else s.dailyCapacity[sel] = Math.max(0, Math.min(24, Number(raw) || 0));
    });
    showToast("Day capacity updated", { type: "success" });
  });

  // Drag & Drop reschedule across calendar dates
  let dragPayload = null;
  container.querySelectorAll("[data-cal-drag]").forEach((chip) => {
    chip.addEventListener("dragstart", (e) => {
      e.stopPropagation();
      dragPayload = chip.dataset.calDrag;
    });
  });
  container.querySelectorAll("[data-cal-date]").forEach((cell) => {
    cell.addEventListener("dragover", (e) => {
      e.preventDefault();
      cell.classList.add("drag-over");
    });
    cell.addEventListener("dragleave", () => cell.classList.remove("drag-over"));
    cell.addEventListener("drop", (e) => {
      e.preventDefault();
      cell.classList.remove("drag-over");
      if (!dragPayload) return;
      const [kind, id] = dragPayload.split("|");
      const targetDate = cell.dataset.calDate;
      store.update((s) => {
        if (kind === "task") {
          const t = s.tasks.find((x) => x.id === id);
          if (t) t.dueDate = targetDate;
        } else if (kind === "ses") {
          const ses = s.sessions.find((x) => x.id === id);
          if (ses) { ses.date = targetDate; ses.locked = true; }
        }
      }, { recordUndo: true, label: "Reschedule item" });
      showToast(`Moved to ${targetDate}`, { type: "success" });
      dragPayload = null;
    });
  });
}
