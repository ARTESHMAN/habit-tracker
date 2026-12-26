import { ACCENT_PRESETS, DEFAULT_XP_CONFIG } from "../core/constants.js";
import { runIntegrityCheck } from "../core/schema.js";
import { createDefaultState } from "../core/schema.js";
import { escapeHTML, copyToClipboard } from "../utils/format.js";
import { icon, openModal, confirmDialog, showToast } from "../utils/dom.js";
import { exportJSONBackup, previewImportJSON } from "../services/backup.js";
import { exportCalendarICS } from "../services/export.js";
import { pushStateToFirebase, pullStateFromFirebase, detectSyncConflict } from "../services/sync.js";
import { requestNotificationPermission, canUseNotifications } from "../services/notifications.js";

export function render(container, ctx) {
  const { state, store, applyAppearance } = ctx;
  const integrity = runIntegrityCheck(state);
  const usageKB = (store.storage.estimateUsageBytes() / 1024).toFixed(1);
  const preBackup = Boolean(store.storage.getPreMigrationBackup());
  const autoBackup = store.storage.getAutoBackup();

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Settings &amp; Data Center</h1>
        <p>Appearance, localization, XP rules, backups, integrity checks, and optional Firebase sync</p>
      </div>
    </div>

    <div class="grid grid-2">
      <!-- Appearance & Localization -->
      <section class="card">
        <div class="card-title">${icon("settings", 16)} Appearance &amp; Preferences</div>
        <div class="field">
          <label>Application Name</label>
          <input type="text" id="st-app-name" value="${escapeHTML(state.settings.appName || "Momentum")}" maxlength="32" />
        </div>
        <div class="form-grid-2">
          <div class="field">
            <label>Theme</label>
            <select id="st-theme">
              <option value="dark" ${state.settings.theme === "dark" ? "selected" : ""}>Dark (Neutral)</option>
              <option value="midnight" ${state.settings.theme === "midnight" ? "selected" : ""}>Midnight Blue</option>
              <option value="forest" ${state.settings.theme === "forest" ? "selected" : ""}>Deep Forest</option>
              <option value="light" ${state.settings.theme === "light" ? "selected" : ""}>Light Mode</option>
            </select>
          </div>
          <div class="field">
            <label>Language / Direction</label>
            <select id="st-lang">
              <option value="en" ${state.settings.language === "en" ? "selected" : ""}>English (LTR)</option>
              <option value="fa" ${state.settings.language === "fa" ? "selected" : ""}>فارسی (RTL)</option>
            </select>
          </div>
          <div class="field">
            <label>Calendar System</label>
            <select id="st-cal">
              <option value="gregorian" ${state.settings.calendar === "gregorian" ? "selected" : ""}>Gregorian</option>
              <option value="jalali" ${state.settings.calendar === "jalali" ? "selected" : ""}>Jalali (Solar Hijri)</option>
            </select>
          </div>
          <div class="field">
            <label>Clock Format</label>
            <select id="st-clock">
              <option value="24h" ${state.settings.clockFormat === "24h" ? "selected" : ""}>24-hour (14:30)</option>
              <option value="12h" ${state.settings.clockFormat === "12h" ? "selected" : ""}>12-hour (2:30 PM)</option>
            </select>
          </div>
          <div class="field">
            <label>Border Radius</label>
            <select id="st-radius">
              <option value="sharp" ${state.settings.radius === "sharp" ? "selected" : ""}>Sharp (Compact)</option>
              <option value="balanced" ${!state.settings.radius || state.settings.radius === "balanced" ? "selected" : ""}>Balanced (Default)</option>
              <option value="soft" ${state.settings.radius === "soft" ? "selected" : ""}>Soft (Rounded)</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>Accent Color</label>
          <div class="swatch-row">
            ${ACCENT_PRESETS.map((p) => `<button type="button" class="swatch ${state.settings.accent === p.id ? "active" : ""}" style="background:${p.hex}" data-accent="${p.id}" title="${p.label}"></button>`).join("")}
          </div>
        </div>
        <label class="switch-row">
          <span class="text-sm">Sound Effects (Focus &amp; Level Up)</span>
          <input type="checkbox" id="st-sound" ${state.settings.soundEnabled !== false ? "checked" : ""} />
        </label>
      </section>

      <!-- Notifications & XP Config -->
      <section class="card">
        <div class="card-title">${icon("bell", 16)} Notifications &amp; XP Rules</div>
        <div class="row-between">
          <span class="text-sm">Browser Notifications (${canUseNotifications() ? Notification.permission : "unsupported"})</span>
          <button type="button" class="btn btn-secondary btn-sm" id="st-req-notif">Enable</button>
        </div>
        <label class="switch-row"><span class="text-sm">Deadline reminders</span><input type="checkbox" id="st-n-dl" ${state.settings.notifications?.deadlines !== false ? "checked" : ""} /></label>
        <label class="switch-row"><span class="text-sm">Habit reminders</span><input type="checkbox" id="st-n-hab" ${state.settings.notifications?.habits !== false ? "checked" : ""} /></label>
        <label class="switch-row"><span class="text-sm">Focus completion alerts</span><input type="checkbox" id="st-n-foc" ${state.settings.notifications?.focus !== false ? "checked" : ""} /></label>

        <div class="form-grid-3 mt-1">
          <div class="field"><label>Task Base XP</label><input type="number" id="st-xp-task" min="5" max="200" value="${state.settings.xpConfig?.taskCompleteBase ?? DEFAULT_XP_CONFIG.taskCompleteBase}" /></div>
          <div class="field"><label>Habit XP</label><input type="number" id="st-xp-hab" min="5" max="100" value="${state.settings.xpConfig?.habitComplete ?? DEFAULT_XP_CONFIG.habitComplete}" /></div>
          <div class="field"><label>Daily XP Cap</label><input type="number" id="st-xp-cap" min="100" max="10000" value="${state.settings.xpConfig?.dailyXpCap ?? DEFAULT_XP_CONFIG.dailyXpCap}" /></div>
        </div>
      </section>

      <!-- Backup, Restore & Integrity -->
      <section class="card">
        <div class="card-title">${icon("shield", 16)} Backup, Restore &amp; Data Integrity</div>
        <div class="callout ${integrity.ok ? "callout-success" : "callout-warning"}">
          ${icon(integrity.ok ? "check" : "info", 16)}
          <div>
            <strong>${integrity.ok ? "All Integrity Checks Passed" : "Integrity Notice"}</strong><br/>
            <span class="text-xs">${integrity.stats.tasks} tasks · ${integrity.stats.sessions} sessions · ${integrity.stats.habits} habits · ${integrity.stats.journal} notes · ${usageKB} KB stored</span>
            ${integrity.warnings.map((w) => `<div class="text-xs mt-1">• ${escapeHTML(w)}</div>`).join("")}
          </div>
        </div>
        <div class="row-wrap">
          <button type="button" class="btn btn-primary btn-sm" id="st-exp-json">${icon("download", 14)} Export JSON</button>
          <label class="btn btn-secondary btn-sm file-label">${icon("upload", 14)} Import JSON (Preview)<input type="file" id="st-imp-json" accept="application/json,.json" hidden /></label>
          <button type="button" class="btn btn-secondary btn-sm" id="st-exp-ics">${icon("calendar", 14)} Export .ics</button>
          <button type="button" class="btn btn-ghost btn-sm" id="st-copy-json">Copy Backup Code</button>
          <button type="button" class="btn btn-ghost btn-sm" id="st-paste-json">Paste Backup Code</button>
        </div>
        ${autoBackup ? `<div class="row-between text-xs text-muted"><span>Auto-backup saved: ${new Date(autoBackup.savedAt).toLocaleString()}</span><button type="button" class="btn btn-ghost btn-sm" id="st-restore-auto">Restore</button></div>` : ""}
        ${preBackup ? `<div class="text-xs text-success">Pre-migration legacy backup snapshot is safely preserved locally.</div>` : ""}
        <div class="mt-1">
          <button type="button" class="btn btn-danger-ghost btn-sm" id="st-reset-all">${icon("trash", 14)} Factory Reset (Requires Confirmation)</button>
        </div>
      </section>

      <!-- Optional Firebase Cloud Sync -->
      <section class="card">
        <div class="card-title">${icon("cloud", 16)} Optional Firebase Sync</div>
        <div class="callout callout-warning">
          ${icon("shield", 16)}
          <div class="text-xs">
            <strong>Security Notice:</strong> A Sync Key in a Realtime Database path is <em>not</em> authentication. Configure Firebase Authentication and restrictive Security Rules before storing sensitive personal data in the cloud. The app works 100% offline without Firebase.
          </div>
        </div>
        <div class="field"><label>Firebase Realtime DB URL</label><input type="url" id="st-fb-url" value="${escapeHTML(state.syncConfig?.firebaseUrl || "")}" placeholder="https://your-project-default-rtdb.firebaseio.com" /></div>
        <div class="field"><label>Sync Path Key (min 6 chars)</label><input type="text" id="st-fb-key" value="${escapeHTML(state.syncConfig?.syncKey || "")}" placeholder="e.g. momentum-my-device-01" /></div>
        <div class="row-wrap">
          <button type="button" class="btn btn-primary btn-sm" id="st-fb-push">${icon("upload", 14)} Push to Cloud</button>
          <button type="button" class="btn btn-secondary btn-sm" id="st-fb-pull">${icon("download", 14)} Pull from Cloud</button>
          <span class="text-xs text-muted" id="st-fb-status">${state.syncConfig?.lastSyncedAt ? `Last sync: ${new Date(state.syncConfig.lastSyncedAt).toLocaleString()}` : "Local only"}</span>
        </div>
      </section>
    </div>
  `;

  // Appearance bindings
  const saveAppearance = () => {
    store.update((s) => {
      s.settings.appName = container.querySelector("#st-app-name").value.trim() || "Momentum";
      s.settings.theme = container.querySelector("#st-theme").value;
      s.settings.language = container.querySelector("#st-lang").value;
      s.settings.calendar = container.querySelector("#st-cal").value;
      s.settings.clockFormat = container.querySelector("#st-clock").value;
      s.settings.radius = container.querySelector("#st-radius").value;
      s.settings.soundEnabled = container.querySelector("#st-sound").checked;
      s.settings.notifications.deadlines = container.querySelector("#st-n-dl").checked;
      s.settings.notifications.habits = container.querySelector("#st-n-hab").checked;
      s.settings.notifications.focus = container.querySelector("#st-n-foc").checked;
      s.settings.xpConfig.taskCompleteBase = Math.max(5, Number(container.querySelector("#st-xp-task").value) || 25);
      s.settings.xpConfig.habitComplete = Math.max(5, Number(container.querySelector("#st-xp-hab").value) || 15);
      s.settings.xpConfig.dailyXpCap = Math.max(100, Number(container.querySelector("#st-xp-cap").value) || 1200);
    });
    applyAppearance();
  };

  ["#st-app-name", "#st-theme", "#st-lang", "#st-cal", "#st-clock", "#st-radius", "#st-sound", "#st-n-dl", "#st-n-hab", "#st-n-foc", "#st-xp-task", "#st-xp-hab", "#st-xp-cap"]
    .forEach((sel) => container.querySelector(sel)?.addEventListener("change", saveAppearance));

  container.querySelectorAll("[data-accent]").forEach((sw) => {
    sw.addEventListener("click", () => {
      store.update((s) => { s.settings.accent = sw.dataset.accent; });
      applyAppearance();
    });
  });

  container.querySelector("#st-req-notif")?.addEventListener("click", async () => {
    const perm = await requestNotificationPermission();
    store.update((s) => { s.settings.notifications.enabled = perm === "granted"; });
    showToast(`Notification permission: ${perm}`, { type: perm === "granted" ? "success" : "warning" });
  });

  // Import Preview Helper
  const handleImportPreview = (rawText) => {
    const preview = previewImportJSON(rawText);
    if (!preview.valid) {
      showToast(preview.issues.join(" "), { type: "error" });
      return;
    }
    openModal({
      title: "Preview Backup Import",
      bodyHTML: `
        <p class="text-sm text-secondary">Detected format: <strong>${escapeHTML(preview.format)}</strong>${preview.migrated ? ` (auto-migrated from ${escapeHTML(preview.fromVersion)})` : ""}.</p>
        <div class="code-preview">Tasks / Deadlines: ${preview.summary.tasks}
Sessions:          ${preview.summary.sessions}
Habits:            ${preview.summary.habits}
Projects:          ${preview.summary.projects}
Goals:             ${preview.summary.goals}
Skills:            ${preview.summary.skills}
Journal Notes:     ${preview.summary.journal}</div>
        <p class="text-xs text-warning">Importing replaces current data. An undo snapshot is kept automatically.</p>
      `,
      confirmText: "Confirm Import",
      onConfirm: () => {
        store.replaceAll(preview.migratedState, { preserveSync: true });
        applyAppearance();
        showToast("Backup imported successfully!", { type: "success" });
        return true;
      }
    });
  };

  container.querySelector("#st-exp-json")?.addEventListener("click", () => {
    exportJSONBackup(state);
    showToast("JSON backup downloaded", { type: "success" });
  });
  container.querySelector("#st-exp-ics")?.addEventListener("click", () => {
    exportCalendarICS(state);
    showToast("Calendar .ics exported", { type: "success" });
  });
  container.querySelector("#st-imp-json")?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => handleImportPreview(String(reader.result || ""));
    reader.readAsText(file);
    e.target.value = "";
  });
  container.querySelector("#st-copy-json")?.addEventListener("click", async () => {
    const ok = await copyToClipboard(JSON.stringify(state));
    showToast(ok ? "Backup code copied to clipboard!" : "Clipboard unavailable — use Export JSON instead.", { type: ok ? "success" : "warning" });
  });
  container.querySelector("#st-paste-json")?.addEventListener("click", () => {
    openModal({
      title: "Paste Backup JSON",
      bodyHTML: `<textarea id="paste-json-area" rows="7" placeholder="Paste exported JSON here..."></textarea>`,
      confirmText: "Preview Import",
      onConfirm: (dlg) => {
        const val = dlg.querySelector("#paste-json-area").value.trim();
        if (!val) return false;
        setTimeout(() => handleImportPreview(val), 180);
        return true;
      }
    });
  });

  container.querySelector("#st-restore-auto")?.addEventListener("click", async () => {
    const ok = await confirmDialog({ title: "Restore Auto-Backup", message: "Replace current state with the last auto-backup snapshot?", confirmText: "Restore" });
    if (ok && autoBackup?.state) {
      store.replaceAll(autoBackup.state, { preserveSync: true });
      showToast("Restored from auto-backup", { type: "success" });
    }
  });

  container.querySelector("#st-reset-all")?.addEventListener("click", async () => {
    const ok = await confirmDialog({
      title: "Factory Reset All Data",
      message: "This clears all tasks, habits, sessions, notes, and XP. Export a JSON backup first if you want to keep your data.",
      confirmText: "Reset Everything",
      danger: true
    });
    if (!ok) return;
    store.replaceAll(createDefaultState());
    applyAppearance();
    showToast("All data reset. Click Undo in the topbar to recover.", { type: "info", duration: 6000 });
  });

  // Firebase Sync
  const statusEl = () => container.querySelector("#st-fb-status");
  container.querySelector("#st-fb-push")?.addEventListener("click", async () => {
    const url = container.querySelector("#st-fb-url").value.trim();
    const key = container.querySelector("#st-fb-key").value.trim();
    try {
      if (statusEl()) statusEl().textContent = "Pushing...";
      const res = await pushStateToFirebase(store.get(), url, key);
      store.update((s) => { s.syncConfig = { ...s.syncConfig, firebaseUrl: url, syncKey: key, lastSyncedAt: res.syncedAt }; }, { silent: true });
      if (statusEl()) statusEl().textContent = `Synced ${new Date(res.syncedAt).toLocaleTimeString()}`;
      showToast("Saved to Firebase Cloud", { type: "success" });
    } catch (err) {
      if (statusEl()) statusEl().textContent = "Sync failed";
      showToast(err.message, { type: "error" });
    }
  });

  container.querySelector("#st-fb-pull")?.addEventListener("click", async () => {
    const url = container.querySelector("#st-fb-url").value.trim();
    const key = container.querySelector("#st-fb-key").value.trim();
    try {
      if (statusEl()) statusEl().textContent = "Fetching...";
      const res = await pullStateFromFirebase(url, key);
      if (res.empty) {
        if (statusEl()) statusEl().textContent = "No remote data found";
        showToast("No cloud snapshot found for this key.", { type: "info" });
        return;
      }
      const conflict = detectSyncConflict(store.get(), res.state);
      const ok = await confirmDialog({
        title: conflict === "conflict_local_newer" ? "Sync Conflict: Local Newer" : "Apply Cloud Snapshot?",
        message: conflict === "conflict_local_newer"
          ? "Your local data appears NEWER than the cloud snapshot. Overwrite local data with the cloud copy?"
          : `Cloud snapshot found (${res.state.tasks.length} tasks, ${res.state.habits.length} habits). Replace local data?`,
        confirmText: "Replace Local Data",
        danger: conflict === "conflict_local_newer"
      });
      if (!ok) { if (statusEl()) statusEl().textContent = "Pull cancelled"; return; }
      store.replaceAll(res.state, { preserveSync: true });
      store.update((s) => { s.syncConfig = { ...s.syncConfig, firebaseUrl: url, syncKey: key, lastSyncedAt: new Date().toISOString() }; }, { silent: true });
      showToast("Loaded data from Firebase Cloud", { type: "success" });
    } catch (err) {
      if (statusEl()) statusEl().textContent = "Pull failed";
      showToast(err.message, { type: "error" });
    }
  });
}
