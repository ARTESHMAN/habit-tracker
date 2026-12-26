import { toISODate } from "../utils/date.js";
import { escapeHTML, formatMinutes, formatTimerSeconds, uid } from "../utils/format.js";
import { icon, showToast } from "../utils/dom.js";
import { playFocusComplete } from "../services/audio.js";
import { sendBrowserNotification } from "../services/notifications.js";

// Persistent module-level timer runtime so switching views does NOT stop the timer
const runtime = {
  mode: "focus",      // "focus" | "short" | "long" | "stopwatch"
  running: false,
  remainingSec: 25 * 60,
  elapsedSec: 0,
  plannedSec: 25 * 60,
  distractions: 0,
  taskId: "",
  fullscreen: false,
  intervalId: null,
  lastContainer: null,
  lastCtx: null
};

export function setSelectedTask(taskId) {
  runtime.taskId = taskId || "";
}

function durationForMode(mode, settings) {
  if (mode === "short") return (Number(settings.shortBreakMinutes) || 5) * 60;
  if (mode === "long") return (Number(settings.longBreakMinutes) || 15) * 60;
  return (Number(settings.focusMinutes) || 25) * 60;
}

function updateDomClockOnly() {
  const display = document.getElementById("ft-time-display");
  const arc = document.getElementById("ft-progress-arc");
  const statusEl = document.getElementById("ft-status-label");
  const distEl = document.getElementById("ft-dist-count");
  if (!display) return;

  const isSW = runtime.mode === "stopwatch";
  display.textContent = formatTimerSeconds(isSW ? runtime.elapsedSec : runtime.remainingSec);
  if (distEl) distEl.textContent = String(runtime.distractions);
  if (statusEl) {
    statusEl.textContent = runtime.running
      ? (isSW ? "Stopwatch running" : (runtime.mode === "focus" ? "Deep focus" : "Recharging"))
      : "Paused / Ready";
  }

  if (arc) {
    const circumference = 2 * Math.PI * 102;
    arc.setAttribute("stroke-dasharray", String(circumference));
    if (isSW) {
      const cycle = (runtime.elapsedSec % 3600) / 3600;
      arc.setAttribute("stroke-dashoffset", String(circumference * (1 - cycle)));
    } else {
      const ratio = runtime.plannedSec > 0 ? runtime.remainingSec / runtime.plannedSec : 0;
      arc.setAttribute("stroke-dashoffset", String(circumference * (1 - ratio)));
    }
  }
}

function completeAndLog(ctx, { manual = false } = {}) {
  const { store, actions } = ctx;
  const state = store.get();
  const isSW = runtime.mode === "stopwatch";
  const actualSec = isSW ? runtime.elapsedSec : (manual ? Math.max(60, runtime.plannedSec - runtime.remainingSec) : runtime.plannedSec);
  const actualMin = Math.max(1, Math.round(actualSec / 60));
  const plannedMin = isSW ? actualMin : Math.round(runtime.plannedSec / 60);

  if (runtime.intervalId) {
    clearInterval(runtime.intervalId);
    runtime.intervalId = null;
  }
  runtime.running = false;

  if (runtime.mode === "focus" || runtime.mode === "stopwatch") {
    const entry = {
      id: uid("foc"),
      taskId: runtime.taskId || "",
      mode: runtime.mode,
      plannedMin,
      actualMin,
      distractions: runtime.distractions,
      note: "",
      date: toISODate(),
      completedAt: new Date().toISOString()
    };

    store.update((s) => {
      s.focusHistory.unshift(entry);
      if (s.focusHistory.length > 500) s.focusHistory.length = 500;
      if (entry.taskId) {
        const task = s.tasks.find((t) => t.id === entry.taskId);
        if (task) task.actualMinutes = (Number(task.actualMinutes) || 0) + actualMin;
        const ses = s.sessions.find((x) => !x.done && x.taskId === entry.taskId && x.date === entry.date);
        if (ses) ses.actualMinutes = (Number(ses.actualMinutes) || 0) + actualMin;
      }
    });

    actions.onFocusLoggedReward(entry);
    playFocusComplete(state.settings.soundEnabled);
    sendBrowserNotification("Focus Session Complete", `Logged ${actualMin}m of focused work!`, {
      enabled: state.settings.notifications?.enabled && state.settings.notifications?.focus
    });
    showToast(`Logged ${actualMin}m focus session`, { type: "success" });
  } else {
    playFocusComplete(state.settings.soundEnabled);
    showToast("Break finished — ready for next focus block!", { type: "info" });
  }

  runtime.elapsedSec = 0;
  runtime.distractions = 0;
  runtime.plannedSec = durationForMode(runtime.mode, state.settings);
  runtime.remainingSec = runtime.plannedSec;

  if (runtime.lastContainer && runtime.lastCtx) {
    render(runtime.lastContainer, runtime.lastCtx);
  }
}

function tick() {
  if (!runtime.running) return;
  if (runtime.mode === "stopwatch") {
    runtime.elapsedSec += 1;
    updateDomClockOnly();
    return;
  }
  runtime.remainingSec = Math.max(0, runtime.remainingSec - 1);
  updateDomClockOnly();
  if (runtime.remainingSec === 0 && runtime.lastCtx) {
    completeAndLog(runtime.lastCtx);
  }
}

export function render(container, ctx) {
  const { state, store } = ctx;
  runtime.lastContainer = container;
  runtime.lastCtx = ctx;

  if (!runtime.running && runtime.mode !== "stopwatch" && runtime.remainingSec === runtime.plannedSec) {
    runtime.plannedSec = durationForMode(runtime.mode, state.settings);
    runtime.remainingSec = runtime.plannedSec;
  }

  const today = toISODate();
  const todayHistory = state.focusHistory.filter((f) => f.date === today);
  const todayMin = todayHistory.reduce((s, f) => s + (Number(f.actualMin) || 0), 0);
  const totalMin = state.focusHistory.reduce((s, f) => s + (Number(f.actualMin) || 0), 0);
  const totalDistractions = state.focusHistory.reduce((s, f) => s + (Number(f.distractions) || 0), 0);
  const activeTasks = state.tasks.filter((t) => !t.archived && t.status !== "done");
  const taskMap = new Map(state.tasks.map((t) => [t.id, t]));
  const isBreak = runtime.mode === "short" || runtime.mode === "long";

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Focus Engine</h1>
        <p>${formatMinutes(todayMin)} today • ${formatMinutes(totalMin)} lifetime • ${totalDistractions} distraction(s) tracked</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="ft-fullscreen">${icon("maximize", 14)} ${runtime.fullscreen ? "Exit Fullscreen" : "Fullscreen"}</button>
      </div>
    </div>

    <div class="grid grid-asymmetric">
      <section class="card focus-stage ${runtime.fullscreen ? "fullscreen" : ""}" id="ft-stage">
        <div class="tabs">
          ${[["focus", "Pomodoro"], ["short", "Short Break"], ["long", "Long Break"], ["stopwatch", "Stopwatch"]]
            .map(([id, lbl]) => `<button type="button" class="tab-btn ${runtime.mode === id ? "active" : ""}" data-ft-mode="${id}">${lbl}</button>`).join("")}
        </div>

        <div class="timer-ring-box">
          <svg class="timer-svg" viewBox="0 0 240 240">
            <circle class="timer-track" cx="120" cy="120" r="102"></circle>
            <circle id="ft-progress-arc" class="timer-arc ${isBreak ? "break" : ""}" cx="120" cy="120" r="102"></circle>
          </svg>
          <div class="timer-readout">
            <div id="ft-time-display" class="timer-time">${formatTimerSeconds(runtime.mode === "stopwatch" ? runtime.elapsedSec : runtime.remainingSec)}</div>
            <div id="ft-status-label" class="timer-state">${runtime.running ? "Deep focus" : "Ready"}</div>
          </div>
        </div>

        <div style="width:100%;max-width:380px">
          <select id="ft-task-select" aria-label="Linked task">
            <option value="">General Focus Session</option>
            ${activeTasks.map((t) => `<option value="${escapeHTML(t.id)}" ${runtime.taskId === t.id ? "selected" : ""}>${escapeHTML(t.title)} (${escapeHTML(t.category)})</option>`).join("")}
          </select>
        </div>

        <div class="row-wrap" style="justify-content:center">
          <button type="button" class="btn btn-primary btn-lg" id="ft-start-pause">${runtime.running ? `${icon("pause", 16)} Pause` : `${icon("play", 16)} Start`}</button>
          <button type="button" class="btn btn-secondary" id="ft-reset">${icon("reset", 15)} Reset</button>
          <button type="button" class="btn btn-ghost" id="ft-log">${icon("check", 15)} Finish &amp; Log</button>
          <button type="button" class="btn btn-danger-ghost btn-sm" id="ft-distract">+ Distraction (<span id="ft-dist-count">${runtime.distractions}</span>)</button>
          ${runtime.fullscreen ? `<button type="button" class="btn btn-ghost btn-sm" id="ft-exit-fs">Exit Fullscreen</button>` : ""}
        </div>

        <div class="form-grid-3" style="width:100%;max-width:380px">
          <div class="field"><label>Focus (m)</label><input type="number" id="ft-cfg-focus" min="1" max="180" value="${Number(state.settings.focusMinutes) || 25}" /></div>
          <div class="field"><label>Short (m)</label><input type="number" id="ft-cfg-short" min="1" max="60" value="${Number(state.settings.shortBreakMinutes) || 5}" /></div>
          <div class="field"><label>Long (m)</label><input type="number" id="ft-cfg-long" min="1" max="90" value="${Number(state.settings.longBreakMinutes) || 15}" /></div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <div class="card-title">${icon("chart", 16)} Session History</div>
          <span class="badge badge-accent">${state.focusHistory.length} logged</span>
        </div>
        ${state.focusHistory.length === 0 ? `<p class="text-sm text-muted">Complete a Pomodoro or Stopwatch session to build your focus history and earn XP.</p>` : `
          <div class="stack" style="gap:7px;max-height:460px;overflow-y:auto">
            ${state.focusHistory.slice(0, 30).map((f) => {
              const linked = f.taskId ? taskMap.get(f.taskId) : null;
              return `
                <div class="list-row">
                  <div>
                    <div class="row-title">${linked ? escapeHTML(linked.title) : "General Focus"}</div>
                    <div class="row-meta">
                      <span class="badge badge-info">${formatMinutes(f.actualMin)}</span>
                      <span class="badge">${escapeHTML(f.mode)}</span>
                      <span>${escapeHTML(f.date)}</span>
                      ${f.distractions > 0 ? `<span class="text-warning">${f.distractions} distraction(s)</span>` : ""}
                    </div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `}
      </section>
    </div>
  `;

  updateDomClockOnly();

  container.querySelectorAll("[data-ft-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (runtime.running && runtime.intervalId) { clearInterval(runtime.intervalId); runtime.intervalId = null; }
      runtime.running = false;
      runtime.mode = btn.dataset.ftMode;
      runtime.elapsedSec = 0;
      runtime.distractions = 0;
      runtime.plannedSec = durationForMode(runtime.mode, state.settings);
      runtime.remainingSec = runtime.plannedSec;
      render(container, ctx);
    });
  });

  container.querySelector("#ft-task-select")?.addEventListener("change", (e) => {
    runtime.taskId = e.target.value;
  });

  container.querySelector("#ft-start-pause")?.addEventListener("click", () => {
    if (runtime.running) {
      runtime.running = false;
      if (runtime.intervalId) { clearInterval(runtime.intervalId); runtime.intervalId = null; }
    } else {
      runtime.running = true;
      runtime.intervalId = setInterval(tick, 1000);
    }
    render(container, ctx);
  });

  container.querySelector("#ft-reset")?.addEventListener("click", () => {
    runtime.running = false;
    if (runtime.intervalId) { clearInterval(runtime.intervalId); runtime.intervalId = null; }
    runtime.elapsedSec = 0;
    runtime.distractions = 0;
    runtime.plannedSec = durationForMode(runtime.mode, state.settings);
    runtime.remainingSec = runtime.plannedSec;
    render(container, ctx);
  });

  container.querySelector("#ft-log")?.addEventListener("click", () => completeAndLog(ctx, { manual: true }));
  container.querySelector("#ft-distract")?.addEventListener("click", () => {
    runtime.distractions += 1;
    updateDomClockOnly();
  });

  const toggleFs = () => {
    runtime.fullscreen = !runtime.fullscreen;
    render(container, ctx);
  };
  container.querySelector("#ft-fullscreen")?.addEventListener("click", toggleFs);
  container.querySelector("#ft-exit-fs")?.addEventListener("click", toggleFs);

  const saveDurations = () => {
    store.update((s) => {
      s.settings.focusMinutes = Math.max(1, Number(container.querySelector("#ft-cfg-focus").value) || 25);
      s.settings.shortBreakMinutes = Math.max(1, Number(container.querySelector("#ft-cfg-short").value) || 5);
      s.settings.longBreakMinutes = Math.max(1, Number(container.querySelector("#ft-cfg-long").value) || 15);
    }, { silent: true });
    if (!runtime.running && runtime.mode !== "stopwatch") {
      runtime.plannedSec = durationForMode(runtime.mode, store.get().settings);
      runtime.remainingSec = runtime.plannedSec;
      updateDomClockOnly();
    }
  };
  container.querySelector("#ft-cfg-focus")?.addEventListener("change", saveDurations);
  container.querySelector("#ft-cfg-short")?.addEventListener("change", saveDurations);
  container.querySelector("#ft-cfg-long")?.addEventListener("change", saveDurations);
}
