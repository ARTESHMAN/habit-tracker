import { useState } from "react";
import { Check, Flame, Pause, Play, Plus, Trash2 } from "lucide-react";
import { addDaysISO, getWeekday, getWeekdayShort, toISODate } from "@/core/date";
import { buildHeatmapData, calculateHabitStreaks, calculateHabitSuccessRate, getHabitProgressOnDate } from "@/engine/habits";
import { useMomentumStore } from "@/store/useMomentumStore";
import type { HabitFrequency, HabitType } from "@/types/momentum";
import { Badge, Button, EmptyState, Kicker, Modal, PageHeader } from "@/components/ui/Primitives";

export function HabitsView() {
  const data = useMomentumStore((s) => s.data);
  const addHabit = useMomentumStore((s) => s.addHabit);
  const toggleHabitDate = useMomentumStore((s) => s.toggleHabitDate);
  const deleteHabit = useMomentumStore((s) => s.deleteHabit);
  const mutate = useMomentumStore((s) => s.mutate);

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Health");
  const [type, setType] = useState<HabitType>("binary");
  const [frequency, setFrequency] = useState<HabitFrequency>("daily");
  const [targetValue, setTargetValue] = useState(1);
  const [unit, setUnit] = useState("");

  const today = toISODate();
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysISO(today, i - 6));
  const heatmap = buildHeatmapData(data.habits, 80, today);
  const active = data.habits.filter((h) => !h.paused);
  const avgRate = active.length ? Math.round(active.reduce((s, h) => s + calculateHabitSuccessRate(h, 30, today), 0) / active.length) : 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addHabit({ title, category, type, frequency, targetValue: type === "binary" ? 1 : targetValue, unit });
    setTitle("");
    setOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="Habit Engine"
        subtitle={`${active.length} active · ${avgRate}% 30-day average consistency`}
        actions={<Button variant="primary" size="sm" onClick={() => setOpen(true)}><Plus size={13} /> New Habit</Button>}
      />

      <section className="surface mb-5 p-5">
        <div className="mb-3 flex items-center justify-between">
          <Kicker>80-Day Consistency Heatmap</Kicker>
          <Badge tone="lime">{avgRate}% 30d avg</Badge>
        </div>
        <div className="grid grid-cols-10 gap-1 sm:grid-cols-[repeat(20,minmax(0,1fr))]">
          {heatmap.map((c) => {
            const lvl = c.ratio === 0 ? 0 : c.ratio < 0.34 ? 1 : c.ratio < 0.67 ? 2 : c.ratio < 1 ? 3 : 4;
            return <div key={c.date} title={`${c.date}: ${c.completed}/${c.total}`} className="aspect-square rounded-[2px]" style={{ backgroundColor: `var(--heat-${lvl})` }} />;
          })}
        </div>
      </section>

      {data.habits.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon={<Flame size={18} />}
            title="Build your habit system"
            description="Track daily, weekly, monthly, time-based, or quantity-based habits with accurate streak math."
            action={<Button variant="primary" onClick={() => setOpen(true)}>Add First Habit</Button>}
          />
        </div>
      ) : (
        <div className="surface px-3">
          {data.habits.map((h) => {
            const st = calculateHabitStreaks(h, today);
            const rate = calculateHabitSuccessRate(h, 30, today);
            return (
              <div key={h.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] px-2 py-3.5 last:border-b-0">
                <div className="min-w-[200px] flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-medium">{h.title}</span>
                    {h.paused && <Badge tone="warning">Paused</Badge>}
                  </div>
                  <div className="font-mono mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--text-muted)]">
                    <Badge>{h.category}</Badge>
                    <Badge>{h.frequency}</Badge>
                    <span>{st.current}{st.unit} streak (best {st.best}{st.unit})</span>
                    <span>{rate}% rate</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {weekDates.map((d) => {
                    const p = getHabitProgressOnDate(h, d);
                    return (
                      <div key={d} className="flex flex-col items-center gap-1">
                        <span className="font-mono text-[9.5px] text-[var(--text-muted)]">{getWeekdayShort(getWeekday(d), data.settings.language).slice(0, 2)}</span>
                        <button
                          type="button"
                          onClick={() => toggleHabitDate(h.id, d)}
                          title={`${d}: ${p.value}/${p.target}`}
                          className={`grid h-6 w-6 place-items-center rounded-[3px] border transition ${
                            p.completed
                              ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                              : "border-[var(--border)] bg-[var(--bg-input)] text-transparent hover:border-[var(--accent)]"
                          }`}
                        >
                          <Check size={12} strokeWidth={2.5} />
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => mutate((d) => { const x = d.habits.find((y) => y.id === h.id); if (x) x.paused = !x.paused; })}
                    className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
                    title={h.paused ? "Resume" : "Pause"}
                  >
                    {h.paused ? <Play size={13} /> : <Pause size={13} />}
                  </button>
                  <button type="button" onClick={() => deleteHabit(h.id)} className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--danger)]" title="Delete">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={open} title="New Habit" onClose={() => setOpen(false)}>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1"><span className="kicker">Name *</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Deep Work 90m" required autoFocus /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className="kicker">Category</span><input value={category} onChange={(e) => setCategory(e.target.value)} /></label>
            <label className="flex flex-col gap-1"><span className="kicker">Schedule</span>
              <select value={frequency} onChange={(e) => setFrequency(e.target.value as HabitFrequency)}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly target</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="flex flex-col gap-1"><span className="kicker">Type</span>
              <select value={type} onChange={(e) => setType(e.target.value as HabitType)}>
                <option value="binary">Yes / No</option>
                <option value="quantity">Quantity</option>
                <option value="time">Time</option>
              </select>
            </label>
            <label className="flex flex-col gap-1"><span className="kicker">Target</span><input type="number" min={1} value={targetValue} onChange={(e) => setTargetValue(Number(e.target.value))} /></label>
            <label className="flex flex-col gap-1"><span className="kicker">Unit</span><input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="min / pages" /></label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Create Habit</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
