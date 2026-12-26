import { useState } from "react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download } from "lucide-react";
import { addDaysISO, toISODate } from "@/core/date";
import { formatHours, formatMinutes } from "@/core/format";
import { buildHeatmapData, calculateHabitSuccessRate } from "@/engine/habits";
import { exportJSONFile, exportTasksCSV } from "@/services/export";
import { useMomentumStore } from "@/store/useMomentumStore";
import { Button, Kicker, PageHeader } from "@/components/ui/Primitives";

const COLORS = ["#C8F169", "#7DD3E8", "#E5B263", "#E57373", "#818CF8"];

export function AnalyticsView() {
  const data = useMomentumStore((s) => s.data);
  const [days, setDays] = useState(7);
  const today = toISODate();
  const start = addDaysISO(today, -(days - 1));

  const focusMin = data.focusHistory.filter((f) => f.date >= start).reduce((s, f) => s + f.actualMin, 0);
  const tasksDone = data.tasks.filter((t) => t.status === "done" && (t.completedAt || "").slice(0, 10) >= start).length;
  const activeHabits = data.habits.filter((h) => !h.paused);
  const habitRate = activeHabits.length ? Math.round(activeHabits.reduce((s, h) => s + calculateHabitSuccessRate(h, days, today), 0) / activeHabits.length) : 0;
  const plannedHrs = data.sessions.filter((s) => s.date >= start && s.date <= today).reduce((s, x) => s + x.hours, 0);

  const series = Array.from({ length: Math.min(14, days) }, (_, i) => {
    const d = addDaysISO(today, i - Math.min(14, days) + 1);
    return {
      day: d.slice(5),
      focus: Math.round((data.focusHistory.filter((f) => f.date === d).reduce((s, f) => s + f.actualMin, 0) / 60) * 10) / 10,
      planned: Math.round(data.sessions.filter((s) => s.date === d).reduce((s, x) => s + x.hours, 0) * 10) / 10,
    };
  });

  const catMap: Record<string, number> = {};
  for (const t of data.tasks) if (!t.archived) catMap[t.category] = (catMap[t.category] || 0) + t.estimatedHours;
  const catData = Object.entries(catMap).map(([name, value]) => ({ name, value: Math.round(value * 10) / 10 }));
  const heatmap = buildHeatmapData(data.habits, 80, today);

  return (
    <div>
      <PageHeader
        title="Analytics"
        subtitle="Computed directly from your real local records"
        actions={
          <>
            <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-input)] p-0.5">
              {[[1, "Day"], [7, "Week"], [30, "Month"], [365, "Year"]].map(([d, l]) => (
                <button key={d} type="button" onClick={() => setDays(Number(d))} className={`rounded-[3px] px-2.5 py-1 text-[12px] ${days === d ? "bg-[var(--bg-elevated)] text-[var(--text)]" : "text-[var(--text-muted)]"}`}>
                  {l}
                </button>
              ))}
            </div>
            <Button variant="secondary" size="sm" onClick={() => exportTasksCSV(data)}><Download size={13} /> CSV</Button>
            <Button variant="primary" size="sm" onClick={() => exportJSONFile(data)}><Download size={13} /> JSON</Button>
          </>
        }
      />

      <div className="surface mb-6 grid grid-cols-2 divide-y divide-[var(--border)] overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {[
          ["Focus Time", formatMinutes(focusMin)],
          ["Tasks Done", String(tasksDone)],
          ["Habit Rate", `${habitRate}%`],
          ["Planned Hours", formatHours(plannedHrs)],
        ].map(([k, v]) => (
          <div key={k} className="p-4 md:p-5">
            <div className="kicker">{k}</div>
            <div className="font-mono mt-1.5 text-[24px] font-medium">{v}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="surface p-5">
          <Kicker>Planned vs Focus Hours</Kicker>
          <div className="mt-3 h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={series}>
                <XAxis dataKey="day" tick={{ fill: "#5C6472", fontSize: 10 }} axisLine={{ stroke: "rgba(255,255,255,0.08)" }} tickLine={false} />
                <YAxis tick={{ fill: "#5C6472", fontSize: 10 }} axisLine={false} tickLine={false} width={28} />
                <Tooltip contentStyle={{ background: "#12151C", border: "1px solid rgba(255,255,255,0.14)", fontSize: 12 }} />
                <Bar dataKey="planned" name="Planned (h)" fill="rgba(125,211,232,0.35)" radius={[2, 2, 0, 0]} />
                <Bar dataKey="focus" name="Focus (h)" fill="#C8F169" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="surface p-5">
          <Kicker>Workload by Category</Kicker>
          {catData.length === 0 ? (
            <p className="mt-4 text-[12.5px] text-[var(--text-muted)]">Add tasks to see category distribution.</p>
          ) : (
            <div className="mt-3 h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={catData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={82} paddingAngle={3}>
                    {catData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "#12151C", border: "1px solid rgba(255,255,255,0.14)", fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="surface p-5 lg:col-span-2">
          <Kicker>80-Day Activity Heatmap</Kicker>
          <div className="mt-3 grid grid-cols-10 gap-1 sm:grid-cols-[repeat(20,minmax(0,1fr))]">
            {heatmap.map((c) => {
              const lvl = c.ratio === 0 ? 0 : c.ratio < 0.34 ? 1 : c.ratio < 0.67 ? 2 : c.ratio < 1 ? 3 : 4;
              return <div key={c.date} title={`${c.date}: ${c.completed}/${c.total}`} className="aspect-square rounded-[2px]" style={{ backgroundColor: `var(--heat-${lvl})` }} />;
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
