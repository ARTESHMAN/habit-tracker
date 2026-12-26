import { addDaysISO, toISODate } from "@/core/date";
import { csvEscape, downloadFile } from "@/core/format";
import type { MomentumState } from "@/types/momentum";

const escICS = (s: unknown) =>
  String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");

const dtDate = (iso: string) => iso.replace(/-/g, "");
const dtTime = (iso: string, hhmm: string) => {
  const [h, m] = (hhmm || "09:00").split(":");
  return `${dtDate(iso)}T${String(h).padStart(2, "0")}${String(m).padStart(2, "0")}00`;
};

export function buildICS(state: Pick<MomentumState, "tasks" | "sessions" | "events">): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Momentum 2.0//EN",
    "CALSCALE:GREGORIAN",
  ];

  for (const t of state.tasks) {
    if (!t.dueDate || t.archived || t.status === "done") continue;
    lines.push("BEGIN:VEVENT", `UID:${escICS(t.id)}@momentum2`, `DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${dtDate(t.dueDate)}`, `DTEND;VALUE=DATE:${dtDate(addDaysISO(t.dueDate, 1))}`);
    lines.push(`SUMMARY:${escICS((t.isDeadline ? "[DEADLINE] " : "") + t.title)}`);
    if (t.notes) lines.push(`DESCRIPTION:${escICS(t.notes)}`);
    lines.push("END:VEVENT");
  }

  for (const s of state.sessions) {
    lines.push("BEGIN:VEVENT", `UID:${escICS(s.id)}@momentum2`, `DTSTAMP:${stamp}`);
    if (s.startTime && s.endTime) {
      lines.push(`DTSTART:${dtTime(s.date, s.startTime)}`, `DTEND:${dtTime(s.date, s.endTime)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${dtDate(s.date)}`, `DTEND;VALUE=DATE:${dtDate(addDaysISO(s.date, 1))}`);
    }
    lines.push(`SUMMARY:${escICS((s.done ? "[DONE] " : "") + s.title)}`, "END:VEVENT");
  }

  for (const ev of state.events) {
    lines.push("BEGIN:VEVENT", `UID:${escICS(ev.id)}@momentum2`, `DTSTAMP:${stamp}`);
    lines.push(`DTSTART:${dtTime(ev.date, ev.startTime)}`, `DTEND:${dtTime(ev.date, ev.endTime)}`);
    lines.push(`SUMMARY:${escICS(ev.title)}`);
    if (ev.recurrence !== "none") lines.push(`RRULE:FREQ=${ev.recurrence.toUpperCase()}`);
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function exportICSFile(state: MomentumState) {
  downloadFile(`momentum-calendar-${toISODate()}.ics`, buildICS(state), "text/calendar;charset=utf-8");
}

export function exportJSONFile(state: MomentumState) {
  downloadFile(`momentum-backup-${toISODate()}.json`, JSON.stringify(state, null, 2), "application/json");
}

export function exportTasksCSV(state: MomentumState) {
  const cols = ["id", "title", "status", "priority", "category", "dueDate", "estimatedHours", "actualMinutes"] as const;
  const rows = state.tasks.map((t) => cols.map((c) => csvEscape(t[c])).join(","));
  downloadFile(`momentum-tasks-${toISODate()}.csv`, [cols.join(","), ...rows].join("\r\n"), "text/csv");
}
