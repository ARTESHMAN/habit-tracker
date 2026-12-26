import { Lock, Play, RefreshCw, Sparkles, Trash2, Unlock } from "lucide-react";
import { formatDisplayDate, getWeekdayShort, toISODate } from "@/core/date";
import { formatHours } from "@/core/format";
import { getAvailableUnitsForDate } from "@/engine/planner";
import { useMomentumStore } from "@/store/useMomentumStore";
import type { PlanStrategy } from "@/types/momentum";
import { Badge, Button, EmptyState, Kicker, PageHeader, ProgressBar } from "@/components/ui/Primitives";

export function PlannerView() {
  const data = useMomentumStore((s) => s.data);
  const mutate = useMomentumStore((s) => s.mutate);
  const runPlanner = useMomentumStore((s) => s.runPlanner);
  const rescheduleMissed = useMomentumStore((s) => s.rescheduleMissed);
  const toggleSession = useMomentumStore((s) => s.toggleSession);
  const toggleLockSession = useMomentumStore((s) => s.toggleLockSession);
  const setFocusTaskId = useMomentumStore((s) => s.setFocusTaskId);
  const setRoute = useMomentumStore((s) => s.setRoute);

  const today = toISODate();
  const report = data.planner.lastReport;
  const doneCount = data.sessions.filter((s) => s.done).length;
  const pct = data.sessions.length ? Math.round((doneCount / data.sessions.length) * 100) : 0;

  const grouped = data.sessions.reduce<Record<string, typeof data.sessions>>((acc, s) => {
    (acc[s.date] ??= []).push(s);
    return acc;
  }, {});

  return (
    <div>
      <PageHeader
        title="Smart Planner"
        subtitle={`${doneCount}/${data.sessions.length} sessions done (${pct}%) · Preserves completed & locked sessions`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={rescheduleMissed}><RefreshCw size={13} /> Reschedule Missed</Button>
            <Button variant="primary" size="sm" onClick={runPlanner}><Sparkles size={13} /> Generate Schedule</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.5fr_0.95fr]">
        <div className="flex flex-col gap-4">
          {report?.warnings.map((w, i) => (
            <div key={i} className={`border border-s-2 border-[var(--border)] bg-[var(--bg-surface)] px-4 py-2.5 text-[12.5px] ${w.type === "overdue" ? "border-s-[var(--danger)] text-[var(--danger)]" : "border-s-[var(--warning)] text-[var(--warning)]"}`}>
              {w.message}
            </div>
          ))}

          <section className="surface p-5">
            <div className="mb-3 flex items-center justify-between">
              <Kicker>Scheduled Sessions</Kicker>
              <Badge tone="lime">{pct}% complete</Badge>
            </div>
            <ProgressBar pct={pct} tall />

            {Object.keys(grouped).length === 0 ? (
              <div className="pt-4">
                <EmptyState
                  icon={<Sparkles size={18} />}
                  title="No sessions scheduled"
                  description="Add quests with hours and deadlines, then generate a conflict-free plan."
                  action={<Button variant="primary" onClick={runPlanner}>Generate Schedule</Button>}
                />
              </div>
            ) : (
              <div className="mt-5 flex flex-col gap-5">
                {Object.keys(grouped).sort().map((d) => {
                  const list = grouped[d];
                  const cap = getAvailableUnitsForDate({ dateISO: d, dailyCapacity: data.dailyCapacity, weekdayCapacity: data.weekdayCapacity, events: data.events }) / 2;
                  const used = list.reduce((s, x) => s + x.hours, 0);
                  return (
                    <div key={d}>
                      <div className="mb-2 flex items-center justify-between border-b border-[var(--border-subtle)] pb-1.5">
                        <strong className={`text-[13px] ${d === today ? "text-[var(--accent)]" : ""}`}>{formatDisplayDate(d, data.settings.calendar, data.settings.language)}</strong>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">{formatHours(used)} / {formatHours(cap)}</span>
                      </div>
                      {list.map((s) => (
                        <div key={s.id} className={`flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] py-2.5 last:border-b-0 ${s.done ? "opacity-50" : ""}`}>
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <input type="checkbox" checked={s.done} onChange={() => toggleSession(s.id)} className="accent-[var(--accent)]" />
                            <div className="min-w-0">
                              <div className={`truncate text-[13px] font-medium ${s.done ? "line-through" : ""}`}>{s.title}</div>
                              <div className="font-mono mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[var(--text-muted)]">
                                {s.startTime && <Badge>{s.startTime}–{s.endTime}</Badge>}
                                <Badge>{formatHours(s.hours)}</Badge>
                                {s.locked && <Badge tone="cyan">Locked</Badge>}
                                {s.overCapacity && <Badge tone="warning">Over cap</Badge>}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={() => toggleLockSession(s.id)} className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]">
                              {s.locked ? <Lock size={13} className="text-[var(--accent)]" /> : <Unlock size={13} />}
                            </button>
                            <button type="button" onClick={() => { setFocusTaskId(s.taskId); setRoute("focus"); }} className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"><Play size={13} /></button>
                            <button type="button" onClick={() => mutate((dr) => { dr.sessions = dr.sessions.filter((x) => x.id !== s.id); }, true)} className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] hover:text-[var(--danger)]"><Trash2 size={13} /></button>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {report && report.explanations.length > 0 && (
            <section className="surface p-5">
              <div className="mb-2 flex items-center justify-between">
                <Kicker>Decision Log</Kicker>
                <Badge tone="lime">{report.strategy}</Badge>
              </div>
              <ul className="list-disc space-y-1 ps-5 text-[12px] text-[var(--text-secondary)]">
                {report.explanations.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            </section>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <section className="surface flex flex-col gap-3 p-5">
            <Kicker>Engine Config</Kicker>
            <label className="flex flex-col gap-1"><span className="kicker">Strategy</span>
              <select value={data.planner.strategy} onChange={(e) => mutate((d) => { d.planner.strategy = e.target.value as PlanStrategy; })}>
                <option value="balanced">Balanced Spread</option>
                <option value="urgency">Urgency Front-Load</option>
                <option value="priority">Priority First</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1"><span className="kicker">Horizon (days)</span>
                <input type="number" min={1} max={60} value={data.planner.horizonDays} onChange={(e) => mutate((d) => { d.planner.horizonDays = Number(e.target.value) || 14; })} />
              </label>
              <label className="flex flex-col gap-1"><span className="kicker">Max Session (h)</span>
                <input type="number" min={0.5} max={6} step={0.5} value={data.planner.maxSessionHours} onChange={(e) => mutate((d) => { d.planner.maxSessionHours = Number(e.target.value) || 2; })} />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1"><span className="kicker">Start</span><input type="time" value={data.planner.workStartTime} onChange={(e) => mutate((d) => { d.planner.workStartTime = e.target.value; })} /></label>
              <label className="flex flex-col gap-1"><span className="kicker">End</span><input type="time" value={data.planner.workEndTime} onChange={(e) => mutate((d) => { d.planner.workEndTime = e.target.value; })} /></label>
            </div>
            <Button variant="primary" onClick={runPlanner}><Sparkles size={13} /> Rebuild Plan</Button>
          </section>

          <section className="surface flex flex-col gap-3 p-5">
            <Kicker>Weekday Capacity (hours)</Kicker>
            <div className="grid grid-cols-2 gap-2.5">
              {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
                <label key={wd} className="flex flex-col gap-1">
                  <span className="kicker">{getWeekdayShort(wd, data.settings.language)}</span>
                  <input type="number" min={0} max={16} step={0.5} value={data.weekdayCapacity[wd] ?? 2} onChange={(e) => mutate((d) => { d.weekdayCapacity[wd] = Math.max(0, Math.min(16, Number(e.target.value) || 0)); })} />
                </label>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
