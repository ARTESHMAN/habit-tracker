import assert from "node:assert/strict";
import { buildICSContent } from "../js/services/export.js";

export function run() {
  const ics = buildICSContent({
    tasks: [{ id: "t1", title: "Exam, Part; 1", dueDate: "2026-12-30", isDeadline: true, status: "todo", archived: false, notes: "Line 1\nLine 2" }],
    sessions: [{ id: "s1", title: "Study Block", date: "2026-12-26", startTime: "09:00", endTime: "10:30", hours: 1.5, done: false }],
    events: [{ id: "e1", title: "Lecture", date: "2026-12-27", startTime: "14:00", endTime: "15:00", recurrence: "weekly" }]
  });

  assert.ok(ics.includes("BEGIN:VCALENDAR"));
  assert.ok(ics.includes("END:VCALENDAR"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20261230"));
  assert.ok(ics.includes("DTEND;VALUE=DATE:20261231"));
  assert.ok(ics.includes("Exam\\, Part\\; 1"));
  assert.ok(ics.includes("Line 1\\nLine 2"));
  assert.ok(ics.includes("DTSTART:20261226T090000"));
  assert.ok(ics.includes("DTEND:20261226T103000"));
  assert.ok(ics.includes("RRULE:FREQ=WEEKLY"));
}
