import { useState } from "react";
import { PenLine, Plus, Search, Trash2 } from "lucide-react";
import { formatDisplayDate, toISODate } from "@/core/date";
import { useMomentumStore } from "@/store/useMomentumStore";
import type { JournalType, MoodId } from "@/types/momentum";
import { Badge, Button, EmptyState, Modal, PageHeader } from "@/components/ui/Primitives";

export function JournalView() {
  const data = useMomentumStore((s) => s.data);
  const addJournal = useMomentumStore((s) => s.addJournal);
  const mutate = useMomentumStore((s) => s.mutate);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [type, setType] = useState<JournalType>("daily");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [achievements, setAchievements] = useState("");
  const [mood, setMood] = useState<MoodId>("good");
  const [tags, setTags] = useState("");

  const entries = data.journal.filter((j) =>
    !search || `${j.title} ${j.content} ${j.achievements} ${j.tags.join(" ")}`.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div>
      <PageHeader
        title="Journal & Knowledge Base"
        subtitle={`${data.journal.length} entries · searchable daily logs & reviews`}
        actions={
          <>
            <div className="relative"><Search size={13} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="w-[180px] ps-8" /></div>
            <Button variant="primary" size="sm" onClick={() => setOpen(true)}><Plus size={13} /> New Entry</Button>
          </>
        }
      />
      {entries.length === 0 ? (
        <div className="surface"><EmptyState icon={<PenLine size={18} />} title="Start your personal log" description="Write daily reflections, weekly reviews, and study notes linked to your progress." action={<Button variant="primary" onClick={() => setOpen(true)}>Write Entry</Button>} /></div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {entries.map((e) => (
            <article key={e.id} className="surface flex flex-col gap-2 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2"><Badge tone="lime">{e.type}</Badge><h3 className="text-[14px] font-semibold">{e.title}</h3></div>
                <button type="button" onClick={() => mutate((d) => { d.journal = d.journal.filter((x) => x.id !== e.id); }, true)} className="text-[var(--text-muted)] hover:text-[var(--danger)]"><Trash2 size={13} /></button>
              </div>
              <div className="font-mono text-[10.5px] text-[var(--text-muted)]">{formatDisplayDate(e.date, data.settings.calendar, data.settings.language)} · {e.mood}</div>
              {e.content && <p className="whitespace-pre-wrap text-[12.5px] text-[var(--text-secondary)]">{e.content}</p>}
              {e.achievements && <p className="text-[12px] text-[var(--success)]"><strong>Wins:</strong> {e.achievements}</p>}
              {e.tags.length > 0 && <div className="flex flex-wrap gap-1">{e.tags.map((t) => <Badge key={t}>#{t}</Badge>)}</div>}
            </article>
          ))}
        </div>
      )}

      <Modal open={open} title="New Journal Entry / Note" onClose={() => setOpen(false)} wide>
        <form onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; addJournal({ type, date: toISODate(), title: title.trim(), content, achievements, reflection: "", mood, tags: tags.split(",").map((x) => x.trim()).filter(Boolean), taskId: "", projectId: "" }); setTitle(""); setContent(""); setAchievements(""); setTags(""); setOpen(false); }} className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className="kicker">Type</span><select value={type} onChange={(e) => setType(e.target.value as JournalType)}><option value="daily">Daily Journal</option><option value="weekly">Weekly Review</option><option value="monthly">Monthly Review</option><option value="note">Knowledge Note</option></select></label>
            <label className="flex flex-col gap-1"><span className="kicker">Mood</span><select value={mood} onChange={(e) => setMood(e.target.value as MoodId)}><option value="great">Great</option><option value="good">Good</option><option value="neutral">Neutral</option><option value="low">Low</option></select></label>
          </div>
          <label className="flex flex-col gap-1"><span className="kicker">Title *</span><input value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus /></label>
          <label className="flex flex-col gap-1"><span className="kicker">Content</span><textarea rows={5} value={content} onChange={(e) => setContent(e.target.value)} /></label>
          <label className="flex flex-col gap-1"><span className="kicker">Wins / Achievements</span><textarea rows={2} value={achievements} onChange={(e) => setAchievements(e.target.value)} /></label>
          <label className="flex flex-col gap-1"><span className="kicker">Tags (comma-separated)</span><input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="study, review" /></label>
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" type="submit">Save Entry</Button></div>
        </form>
      </Modal>
    </div>
  );
}
