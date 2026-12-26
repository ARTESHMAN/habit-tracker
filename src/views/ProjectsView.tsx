import { useState } from "react";
import { FolderKanban, Plus, Trash2 } from "lucide-react";
import { formatHours, formatMinutes, uid } from "@/core/format";
import { useMomentumStore } from "@/store/useMomentumStore";
import { Badge, Button, EmptyState, Modal, PageHeader, ProgressBar } from "@/components/ui/Primitives";

export function ProjectsView() {
  const data = useMomentumStore((s) => s.data);
  const addProject = useMomentumStore((s) => s.addProject);
  const mutate = useMomentumStore((s) => s.mutate);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [msText, setMsText] = useState("");

  return (
    <div>
      <PageHeader title="Projects" subtitle={`${data.projects.filter((p) => p.status === "active").length} active project(s)`} actions={<Button variant="primary" size="sm" onClick={() => setOpen(true)}><Plus size={13} /> New Project</Button>} />
      {data.projects.length === 0 ? (
        <div className="surface"><EmptyState icon={<FolderKanban size={18} />} title="No projects yet" description="Group tasks, milestones, and tracked focus hours into structured projects." action={<Button variant="primary" onClick={() => setOpen(true)}>Create Project</Button>} /></div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.projects.map((p) => {
            const linked = data.tasks.filter((t) => t.projectId === p.id && !t.archived);
            const doneTasks = linked.filter((t) => t.status === "done").length;
            const msDone = p.milestones.filter((m) => m.done).length;
            const total = linked.length + p.milestones.length;
            const pct = total ? Math.round(((doneTasks + msDone) / total) * 100) : 0;
            return (
              <article key={p.id} className="surface flex flex-col gap-3 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.color }} /><h3 className="text-[15px] font-semibold">{p.title}</h3></div>
                  <button type="button" onClick={() => mutate((d) => { d.projects = d.projects.filter((x) => x.id !== p.id); }, true)} className="text-[var(--text-muted)] hover:text-[var(--danger)]"><Trash2 size={14} /></button>
                </div>
                {p.description && <p className="text-[12.5px] text-[var(--text-secondary)]">{p.description}</p>}
                <ProgressBar pct={pct} tall />
                <div className="flex flex-wrap gap-1.5">
                  <Badge>{doneTasks}/{linked.length} tasks</Badge>
                  <Badge>{msDone}/{p.milestones.length} milestones</Badge>
                  <Badge tone="cyan">{formatMinutes(linked.reduce((s, t) => s + t.actualMinutes, 0))}</Badge>
                  <Badge>{formatHours(linked.reduce((s, t) => s + t.estimatedHours, 0))} est</Badge>
                  {p.dueDate && <Badge tone="warning">Due {p.dueDate}</Badge>}
                </div>
                {p.milestones.map((m) => (
                  <label key={m.id} className={`flex cursor-pointer items-center gap-2 text-[12.5px] ${m.done ? "line-through opacity-55" : ""}`}>
                    <input type="checkbox" checked={m.done} onChange={() => mutate((d) => { const ms = d.projects.find((x) => x.id === p.id)?.milestones.find((y) => y.id === m.id); if (ms) ms.done = !ms.done; })} className="accent-[var(--accent)]" />
                    {m.title}
                  </label>
                ))}
              </article>
            );
          })}
        </div>
      )}

      <Modal open={open} title="New Project" onClose={() => setOpen(false)}>
        <form onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; addProject({ title: title.trim(), description: desc, status: "active", color: "#7DD3E8", dueDate, milestones: msText.split("\n").map((x) => x.trim()).filter(Boolean).map((t) => ({ id: uid("ms"), title: t, done: false })), notes: "", skillId: "" }); setTitle(""); setDesc(""); setMsText(""); setOpen(false); }} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1"><span className="kicker">Title *</span><input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus /></label>
          <label className="flex flex-col gap-1"><span className="kicker">Description</span><textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
          <label className="flex flex-col gap-1"><span className="kicker">Due Date</span><input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></label>
          <label className="flex flex-col gap-1"><span className="kicker">Milestones (one per line)</span><textarea rows={3} value={msText} onChange={(e) => setMsText(e.target.value)} /></label>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" type="submit">Create</Button></div>
        </form>
      </Modal>
    </div>
  );
}
