import { validateImportedData } from "../core/schema.js";
import { migrateState } from "../core/migrations.js";
import { downloadFile, csvEscape } from "../utils/format.js";
import { toISODate } from "../utils/date.js";

export function exportJSONBackup(state) {
  const filename = `momentum-backup-${toISODate()}.json`;
  const payload = JSON.stringify(state, null, 2);
  downloadFile(filename, payload, "application/json;charset=utf-8");
  return filename;
}

export function previewImportJSON(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return { valid: false, issues: [`Invalid JSON: ${err.message}`] };
  }
  const validation = validateImportedData(parsed);
  if (!validation.valid) return validation;
  const migrated = migrateState(parsed);
  return {
    ...validation,
    migratedState: migrated.state,
    migrated: migrated.migrated,
    fromVersion: migrated.fromVersion
  };
}

export function exportTasksCSV(tasks = []) {
  const headers = ["id", "title", "status", "priority", "category", "dueDate", "estimatedHours", "actualMinutes", "isDeadline", "archived"];
  const rows = tasks.map((t) => headers.map((h) => csvEscape(t[h])).join(","));
  const csv = [headers.join(","), ...rows].join("\r\n");
  downloadFile(`momentum-tasks-${toISODate()}.csv`, csv, "text/csv;charset=utf-8");
}

export function exportFocusCSV(focusHistory = []) {
  const headers = ["date", "mode", "plannedMin", "actualMin", "distractions", "taskId", "note"];
  const rows = focusHistory.map((f) => headers.map((h) => csvEscape(f[h])).join(","));
  const csv = [headers.join(","), ...rows].join("\r\n");
  downloadFile(`momentum-focus-${toISODate()}.csv`, csv, "text/csv;charset=utf-8");
}

export function exportHabitsCSV(habits = []) {
  const headers = ["id", "title", "category", "frequency", "type", "targetValue", "unit", "totalCompleted", "paused"];
  const rows = habits.map((h) => [
    h.id, h.title, h.category, h.frequency, h.type, h.targetValue, h.unit,
    (h.completedDates || []).length, h.paused
  ].map(csvEscape).join(","));
  const csv = [headers.join(","), ...rows].join("\r\n");
  downloadFile(`momentum-habits-${toISODate()}.csv`, csv, "text/csv;charset=utf-8");
}
