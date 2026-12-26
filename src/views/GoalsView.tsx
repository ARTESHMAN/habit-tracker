import { useState } from "react";
import { Plus, Target, Trash2 } from "lucide-react";
import { uid } from "@/core/format";
import { useMomentumStore } from "@/store/useMomentumStore";
import type { GoalHorizon } from "@/types/momentum";
import { Badge, Button, EmptyState, Modal, PageHeader, ProgressBar } from "@/components/ui/Primitives";

export function GoalsView() {
  const data = useMomentumStore((s) => s.data);
  const addGoal = useMomentumStore((s) => s.addGoal);
  const mutate = useMomentumStore((s) => s.mutate);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [horizon, setHorizon] = useState<GoalHorizon>("quarterly");
  const [dueDate, setDueDate] = useState("");
  const [msText, setMsText] = useState("");

  return (
    <div>
      <PageHeader title="Goals" subtitle="Yearly, quarterly, and monthly milestones" actions={<Button variant="primary" size="sm" onClick={() => setOpen(true)}><Plus size={13} /> New Goal</Button>} />
      {data.goals.length === 0 ? (
        <div className="surface"><EmptyState icon={<Target size={18} />} title="Define your long-term compass" description="Track quarterly objectives and link milestones to stay aligned." action={<Button variant="primary" onClick={() => setOpen(true)}>Create Goal</Button>} /></div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.goals.map((g) => {
            const doneMs = g.milestones.filter((m) => m.done).length;
            const pct = g.milestones.length ? Math.round((doneMs / g.milestones.length) * 100) : g.progress;
            return (
              <article key={g.id} className="surface flex flex-col gap-3 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><h3 className="text-[15px] font-semibold">{g.title}</h3><Badge tone="lime">{g.horizon}</Badge></div>
                  <button type="button" onClick={() => mutate((d) => { d.goals = d.goals.filter((x) => x.id !== g.id); }, true)} className="text-[var(--text-muted)] hover:text-[var(--danger)]"><Trash2 size={14} /></button>
                </div>
                <ProgressBar pct={pct} tall />
                {g.dueDate && <div className="font-mono text-[11px] text-[var(--text-muted)]">Target: {g.dueDate}</div>}
                {g.milestones.map((m) => (
                  <label key={m.id} className={`flex cursor-pointer items-center gap-2 text-[12.5px] ${m.done ? "line-through opacity-55" : ""}`}>
                    <input type="checkbox" checked={m.done} onChange={() => mutate((d) => {
                      const gg = d.goals.find((x) => x.id === g.id);
                      const ms = gg?.milestones.find((y) => y.id === m.id);
                      if (ms && gg) { ms.done = !ms.done; gg.progress = Math.round((gg.milestones.filter((z) => z.done).length / gg.milestones.length) * 100); if (gg.progress === 100) gg.status = "completed"; }
                    })} className="accent-[var(--accent)]" />
                    {m.title}
                  </label>
                ))}
              </article>
            );
          })}
        </div>
      )}

      <Modal open={open} title="New Goal" onClose={() => setOpen(false)}>
        <form onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; addGoal({ title: title.trim(), horizon, status: "active", dueDate, progress: 0, milestones: msText.split("\n").map((x) => x.trim()).filter(Boolean).map((t) => ({ id: uid("gms"), title: t, done: false })), projectIds: [], skillIds: [], dependencyIds: [], notes: "" }); setTitle(""); setMsText(""); setOpen(false); }} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1"><span className="kicker">Goal *</span><input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className="kicker">Horizon</span><select value={horizon} onChange={(e) => setHorizon(e.target.value as GoalHorizon)}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></label>
            <label className="flex flex-col gap-1"><span className="kicker">Target Date</span><input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></label>
          </div>
          <label className="flex flex-col gap-1"><span className="kicker">Milestones (one per line)</span><textarea rows={3} value={msText} onChange={(e) => setMsText(e.target.value)} /></label>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" type="submit">Create</Button></div>
        </form>
      </Modal>
    </div>
  );
}
