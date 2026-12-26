import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, Plus, Trash2 } from "lucide-react";
import {
  addDaysISO,
  formatDisplayDate,
  getGregorianMonthName,
  getJalaliMonthName,
  getWeekday,
  getWeekdayShort,
  isoToJalali,
  jalaliMonthLength,
  jalaliToISO,
  toISODate,
} from "@/core/date";
import { formatHours } from "@/core/format";
import { doesEventOccurOnDate, getAvailableUnitsForDate } from "@/engine/planner";
import { exportICSFile } from "@/services/export";
import { useMomentumStore } from "@/store/useMomentumStore";
import type { Recurrence } from "@/types/momentum";
import { Badge, Button, Modal, PageHeader } from "@/components/ui/Primitives";

export function CalendarView() {
  const data = useMomentumStore((s) => s.data);
  const mutate = useMomentumStore((s) => s.mutate);
  const toggleSession = useMomentumStore((s) => s.toggleSession);
  const addEvent = useMomentumStore((s) => s.addEvent);
  const deleteEvent = useMomentumStore((s) => s.deleteEvent);
  const pushToast = useMomentumStore((s) => s.pushToast);

  const today = toISODate();
  const [cursor, setCursor] = useState(today);
  const [selected, setSelected] = useState(today);
  const [evModal, setEvModal] = useState(false);
  const [evTitle, setEvTitle] = useState("");
  const [evStart, setEvStart] = useState("10:00");
  const [evEnd, setEvEnd] = useState("11:30");
  const [evRec, setEvRec] = useState<Recurrence>("none");

  const calMode = data.settings.calendar;
  const lang = data.settings.language;
  const weekStart = calMode === "jalali" ? 6 : 1;

  let headerTitle = "";
  const cells: Array<{ iso: string; inMonth: boolean }> = [];

  if (calMode === "jalali") {
    const jc = isoToJalali(cursor);
    headerTitle = `${getJalaliMonthName(jc.jm, lang)} ${jc.jy}`;
    const first = jalaliToISO(jc.jy, jc.jm, 1);
    const len = jalaliMonthLength(jc.jy, jc.jm);
    const offset = (getWeekday(first) - weekStart + 7) % 7;
    for (let i = 0; i < offset; i++) cells.push({ iso: addDaysISO(first, i - offset), inMonth: false });
    for (let d = 1; d <= len; d++) cells.push({ iso: jalaliToISO(jc.jy, jc.jm, d), inMonth: true });
  } else {
    const [gy, gm] = cursor.split("-").map(Number);
    headerTitle = `${getGregorianMonthName(gm)} ${gy}`;
    const first = `${gy}-${String(gm).padStart(2, "0")}-01`;
    const len = new Date(gy, gm, 0).getDate();
    const offset = (getWeekday(first) - weekStart + 7) % 7;
    for (let i = 0; i < offset; i++) cells.push({ iso: addDaysISO(first, i - offset), inMonth: false });
    for (let d = 1; d <= len; d++) cells.push({ iso: `${gy}-${String(gm).padStart(2, "0")}-${String(d).padStart(2, "0")}`, inMonth: true });
  }
  while (cells.length % 7 !== 0) cells.push({ iso: addDaysISO(cells[cells.length - 1].iso, 1), inMonth: false });

  const shift = (dir: number) => {
    if (calMode === "jalali") {
      const j = isoToJalali(cursor);
      let ny = j.jy;
      let nm = j.jm + dir;
      if (nm > 12) { nm = 1; ny++; }
      if (nm < 1) { nm = 12; ny--; }
      setCursor(jalaliToISO(ny, nm, 1));
    } else {
      const [gy, gm] = cursor.split("-").map(Number);
      setCursor(toISODate(new Date(gy, gm - 1 + dir, 1)));
    }
  };

  const dayDeadlines = data.tasks.filter((t) => !t.archived && t.dueDate === selected);
  const daySessions = data.sessions.filter((s) => s.date === selected);
  const dayEvents = data.events.filter((e) => doesEventOccurOnDate(e, selected));
  const selCap = getAvailableUnitsForDate({ dateISO: selected, dailyCapacity: data.dailyCapacity, weekdayCapacity: data.weekdayCapacity, events: data.events }) / 2;

  return (
    <div>
      <PageHeader
        title="Calendar"
        subtitle={headerTitle}
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => mutate((d) => { d.settings.calendar = d.settings.calendar === "jalali" ? "gregorian" : "jalali"; })}>
              {calMode === "jalali" ? "Gregorian" : "Jalali"}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setEvModal(true)}><Plus size={13} /> Event</Button>
            <Button variant="secondary" size="sm" onClick={() => { exportICSFile(data); pushToast("Exported .ics calendar", "success"); }}>
              <Download size={13} /> .ics
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.55fr_0.9fr]">
        <section className="surface p-4 md:p-5">
          <div className="mb-4 flex items-center justify-between">
            <button type="button" onClick={() => shift(-1)} className="grid h-8 w-8 place-items-center rounded border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]"><ChevronLeft size={16} /></button>
            <div className="flex items-center gap-2.5">
              <strong className="text-[14px]">{headerTitle}</strong>
              <Button variant="ghost" size="sm" onClick={() => { setCursor(today); setSelected(today); }}>Today</Button>
            </div>
            <button type="button" onClick={() => shift(1)} className="grid h-8 w-8 place-items-center rounded border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text)]"><ChevronRight size={16} /></button>
          </div>

          <div className="grid grid-cols-7 pb-2 text-center font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i}>{getWeekdayShort((weekStart + i) % 7, lang).slice(0, 3)}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 md:gap-0 md:border-s md:border-t md:border-[var(--border-subtle)]">
            {cells.map(({ iso, inMonth }) => {
              const j = isoToJalali(iso);
              const primary = calMode === "jalali" ? j.jd : Number(iso.slice(8));
              const alt = calMode === "jalali" ? Number(iso.slice(8)) : j.jd;
              const dl = data.tasks.filter((t) => !t.archived && t.dueDate === iso);
              const ses = data.sessions.filter((s) => s.date === iso);
              const evs = data.events.filter((e) => doesEventOccurOnDate(e, iso));
              const isToday = iso === today;
              const isSel = iso === selected;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelected(iso)}
                  className={`flex min-h-[48px] flex-col items-center gap-1 rounded-[var(--radius-sm)] border p-1.5 text-start transition md:min-h-[90px] md:items-stretch md:rounded-none md:border-0 md:border-b md:border-e md:border-[var(--border-subtle)] md:p-2 ${
                    inMonth ? "" : "opacity-30"
                  } ${isSel ? "border-[var(--accent-border)] bg-[var(--accent-soft)]" : "border-transparent hover:bg-[var(--bg-hover)]"}`}
                >
                  <div className="flex w-full items-center justify-center md:justify-between">
                    <span className={`font-mono grid h-6 w-6 place-items-center rounded-full text-[12px] font-semibold md:h-auto md:w-auto md:rounded-[3px] md:px-1 ${
                      isToday ? "bg-[var(--accent)] text-[var(--accent-ink)]" : ""
                    }`}>
                      {primary}
                    </span>
                    <span className="font-mono hidden text-[9.5px] text-[var(--text-muted)] md:inline">{alt}</span>
                  </div>
                  {/* Mobile indicator dots */}
                  <div className="mt-auto flex items-center justify-center gap-1 md:hidden">
                    {dl.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-[var(--danger)]" />}
                    {ses.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-2)]" />}
                    {evs.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />}
                  </div>
                  {/* Desktop chips */}
                  <div className="hidden flex-col gap-0.5 md:flex">
                    {dl.slice(0, 2).map((t) => (
                      <div key={t.id} className="truncate rounded-[2px] bg-[rgba(229,115,115,0.12)] px-1 py-0.5 text-[10px] text-[var(--danger)]">{t.title}</div>
                    ))}
                    {ses.slice(0, 2).map((s) => (
                      <div key={s.id} className={`truncate rounded-[2px] bg-[var(--accent-2-soft)] px-1 py-0.5 text-[10px] text-[var(--accent-2)] ${s.done ? "line-through opacity-55" : ""}`}>{s.title}</div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <aside className="surface flex flex-col gap-3 p-5">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-[15px] font-semibold">{formatDisplayDate(selected, calMode, lang)}</h3>
              <p className="font-mono text-[11px] text-[var(--text-muted)]">{formatDisplayDate(selected, calMode === "jalali" ? "gregorian" : "jalali", lang)}</p>
            </div>
            <Badge tone="cyan">{formatHours(selCap)} free</Badge>
          </div>
          <label className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={24}
              step={0.5}
              placeholder="Override hours"
              value={data.dailyCapacity[selected] ?? ""}
              onChange={(e) => {
                const raw = e.target.value;
                mutate((d) => {
                  if (raw === "") delete d.dailyCapacity[selected];
                  else d.dailyCapacity[selected] = Math.max(0, Math.min(24, Number(raw) || 0));
                });
              }}
              className="flex-1"
            />
          </label>
          <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3">
            {dayEvents.map((ev) => (
              <div key={ev.id} className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2 text-[12.5px]">
                <div><div className="font-medium">{ev.title}</div><div className="font-mono text-[10px] text-[var(--text-muted)]">{ev.startTime}–{ev.endTime} · {ev.recurrence}</div></div>
                <button type="button" onClick={() => deleteEvent(ev.id)} className="text-[var(--text-muted)] hover:text-[var(--danger)]"><Trash2 size={13} /></button>
              </div>
            ))}
            {dayDeadlines.map((t) => (
              <div key={t.id} className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2 text-[12.5px]">
                <span className="truncate">{t.title}</span>
                <Badge tone="danger">Due</Badge>
              </div>
            ))}
            {daySessions.map((s) => (
              <div key={s.id} className={`flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2 text-[12.5px] ${s.done ? "line-through opacity-50" : ""}`}>
                <input type="checkbox" checked={s.done} onChange={() => toggleSession(s.id)} className="accent-[var(--accent)]" />
                <span className="truncate">{s.title}</span>
              </div>
            ))}
            {!dayEvents.length && !dayDeadlines.length && !daySessions.length && (
              <p className="text-[12px] text-[var(--text-muted)]">No events, deadlines, or sessions on this day.</p>
            )}
          </div>
          <Button variant="ghost" size="sm" onClick={() => setEvModal(true)}><Plus size={13} /> Add Event</Button>
        </aside>
      </div>

      <Modal open={evModal} title={`Add Event (${selected})`} onClose={() => setEvModal(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!evTitle.trim()) return;
            addEvent({ title: evTitle.trim(), date: selected, startTime: evStart, endTime: evEnd, recurrence: evRec, color: "#C8F169", notes: "", blocksPlanner: true });
            setEvTitle("");
            setEvModal(false);
          }}
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1"><span className="kicker">Title *</span><input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} required autoFocus /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className="kicker">Start</span><input type="time" value={evStart} onChange={(e) => setEvStart(e.target.value)} /></label>
            <label className="flex flex-col gap-1"><span className="kicker">End</span><input type="time" value={evEnd} onChange={(e) => setEvEnd(e.target.value)} /></label>
          </div>
          <label className="flex flex-col gap-1"><span className="kicker">Recurrence</span>
            <select value={evRec} onChange={(e) => setEvRec(e.target.value as Recurrence)}>
              <option value="none">One-time</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </label>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setEvModal(false)}>Cancel</Button><Button variant="primary" type="submit">Save</Button></div>
        </form>
      </Modal>
    </div>
  );
}
