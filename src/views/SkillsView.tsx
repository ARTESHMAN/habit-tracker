import { useState } from "react";
import { BookOpen, Plus, Trash2 } from "lucide-react";
import { safeUrl, uid } from "@/core/format";
import { getLevelInfo } from "@/engine/rpg";
import { useMomentumStore } from "@/store/useMomentumStore";
import { Badge, Button, EmptyState, Modal, PageHeader, ProgressBar } from "@/components/ui/Primitives";

export function SkillsView() {
  const data = useMomentumStore((s) => s.data);
  const addSkill = useMomentumStore((s) => s.addSkill);
  const mutate = useMomentumStore((s) => s.mutate);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Engineering");
  const [targetLevel, setTargetLevel] = useState(10);
  const [roadText, setRoadText] = useState("");
  const [resText, setResText] = useState("");

  return (
    <div>
      <PageHeader title="Skill Tree & Learning" subtitle="Custom skills with roadmaps, prerequisites, and skill XP" actions={<Button variant="primary" size="sm" onClick={() => setOpen(true)}><Plus size={13} /> New Skill</Button>} />
      {data.skills.length === 0 ? (
        <div className="surface"><EmptyState icon={<BookOpen size={18} />} title="Build your Skill Tree" description="Link tasks and habits to skills to level them up automatically." action={<Button variant="primary" onClick={() => setOpen(true)}>Add Skill</Button>} /></div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.skills.map((sk) => {
            const info = getLevelInfo(sk.xp);
            return (
              <article key={sk.id} className="surface flex flex-col gap-3 p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2"><h3 className="text-[15px] font-semibold">{sk.name}</h3><Badge tone="cyan">Lv. {info.level}/{sk.targetLevel}</Badge></div>
                  <button type="button" onClick={() => mutate((d) => { d.skills = d.skills.filter((x) => x.id !== sk.id); }, true)} className="text-[var(--text-muted)] hover:text-[var(--danger)]"><Trash2 size={14} /></button>
                </div>
                <div className="flex gap-2"><Badge>{sk.category}</Badge><Badge>{info.xp} XP</Badge></div>
                <ProgressBar pct={info.pct} color="var(--accent-2)" tall />
                {sk.roadmap.map((r) => (
                  <label key={r.id} className={`flex cursor-pointer items-center gap-2 text-[12.5px] ${r.done ? "line-through opacity-55" : ""}`}>
                    <input type="checkbox" checked={r.done} onChange={() => mutate((d) => { const x = d.skills.find((s) => s.id === sk.id)?.roadmap.find((y) => y.id === r.id); if (x) x.done = !x.done; })} className="accent-[var(--accent)]" />
                    {r.title}
                  </label>
                ))}
                {sk.resources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {sk.resources.map((r, i) => r.url ? <a key={i} href={r.url} target="_blank" rel="noopener noreferrer" className="font-mono rounded border border-[var(--accent-2-border)] bg-[var(--accent-2-soft)] px-2 py-0.5 text-[10.5px] text-[var(--accent-2)]">{r.title} ↗</a> : <Badge key={i}>{r.title}</Badge>)}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Modal open={open} title="New Skill" onClose={() => setOpen(false)}>
        <form onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          const resources = resText.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => { const [t, u] = line.split("|").map((p) => p.trim()); return { title: t, url: safeUrl(u || "") }; });
          addSkill({ name: name.trim(), category, targetLevel, color: "#7DD3E8", prerequisites: [], roadmap: roadText.split("\n").map((l) => l.trim()).filter(Boolean).map((t) => ({ id: uid("rm"), title: t, done: false })), resources, notes: "" });
          setName(""); setRoadText(""); setResText(""); setOpen(false);
        }} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1"><span className="kicker">Skill Name *</span><input value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className="kicker">Category</span><input value={category} onChange={(e) => setCategory(e.target.value)} /></label>
            <label className="flex flex-col gap-1"><span className="kicker">Target Level</span><input type="number" min={2} max={100} value={targetLevel} onChange={(e) => setTargetLevel(Number(e.target.value))} /></label>
          </div>
          <label className="flex flex-col gap-1"><span className="kicker">Roadmap Steps (one per line)</span><textarea rows={3} value={roadText} onChange={(e) => setRoadText(e.target.value)} /></label>
          <label className="flex flex-col gap-1"><span className="kicker">Resources (Title | URL)</span><textarea rows={2} value={resText} onChange={(e) => setResText(e.target.value)} /></label>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" type="submit">Add Skill</Button></div>
        </form>
      </Modal>
    </div>
  );
}
