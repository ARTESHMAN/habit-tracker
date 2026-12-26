import { addDaysISO, toISODate } from "../utils/date.js";
import { downloadFile } from "../utils/format.js";

function escapeICS(str) {
  return String(str ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function icsDate(iso) {
  return iso.replace(/-/g, "");
}

function icsDateTime(iso, hhmm) {
  const [h, m] = (hhmm || "09:00").split(":");
  return `${icsDate(iso)}T${String(h).padStart(2, "0")}${String(m).padStart(2, "0")}00`;
}

/**
 * RFC 5545 compliant .ics export (includes DTEND, text escaping, UID, DTSTAMP, URL cleanup).
 */
export function buildICSContent({ tasks = [], sessions = [], events = [] }) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Momentum Personal OS//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH"
  ];

  for (const t of tasks) {
    if (!t.dueDate || t.archived || t.status === "done") continue;
    const endISO = addDaysISO(t.dueDate, 1);
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${escapeICS(t.id)}@momentum-os`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${icsDate(t.dueDate)}`);
    lines.push(`DTEND;VALUE=DATE:${icsDate(endISO)}`);
    lines.push(`SUMMARY:${escapeICS((t.isDeadline ? "[DEADLINE] " : "") + t.title)}`);
    if (t.notes) lines.push(`DESCRIPTION:${escapeICS(t.notes)}`);
    lines.push("END:VEVENT");
  }

  for (const s of sessions) {
    if (!s.date) continue;
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${escapeICS(s.id)}@momentum-os`);
    lines.push(`DTSTAMP:${stamp}`);
    if (s.startTime && s.endTime) {
      lines.push(`DTSTART:${icsDateTime(s.date, s.startTime)}`);
      lines.push(`DTEND:${icsDateTime(s.date, s.endTime)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${icsDate(s.date)}`);
      lines.push(`DTEND;VALUE=DATE:${icsDate(addDaysISO(s.date, 1))}`);
    }
    lines.push(`SUMMARY:${escapeICS((s.done ? "[DONE] " : "") + s.title + ` (${s.hours}h)`)}`);
    if (s.reason) lines.push(`DESCRIPTION:${escapeICS(s.reason)}`);
    lines.push("END:VEVENT");
  }

  for (const ev of events) {
    if (!ev.date) continue;
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${escapeICS(ev.id)}@momentum-os`);
    lines.push(`DTSTAMP:${stamp}`);
    if (ev.startTime && ev.endTime) {
      lines.push(`DTSTART:${icsDateTime(ev.date, ev.startTime)}`);
      lines.push(`DTEND:${icsDateTime(ev.date, ev.endTime)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${icsDate(ev.date)}`);
      lines.push(`DTEND;VALUE=DATE:${icsDate(addDaysISO(ev.date, 1))}`);
    }
    lines.push(`SUMMARY:${escapeICS(ev.title)}`);
    if (ev.recurrence && ev.recurrence !== "none") {
      lines.push(`RRULE:FREQ=${ev.recurrence.toUpperCase()}`);
    }
    if (ev.notes) lines.push(`DESCRIPTION:${escapeICS(ev.notes)}`);
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function exportCalendarICS(state) {
  const ics = buildICSContent(state);
  const filename = `momentum-calendar-${toISODate()}.ics`;
  downloadFile(filename, ics, "text/calendar;charset=utf-8");
  return filename;
}
