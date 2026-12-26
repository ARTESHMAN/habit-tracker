import { useState } from "react";
import { Archive, Edit3, Play, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { diffDaysISO, formatDisplayDate, toISODate } from "@/core/date";
import { formatHours, formatRelativeDays } from "@/core/format";
import { PRIORITY_META } from "@/core/constants";
import { useMomentumStore } from "@/store/useMomentumStore";
import type { Task, TaskStatus } from "@/types/momentum";
import { Badge, Button, EmptyState, PageHeader, QuestCircle } from "@/components/ui/Primitives";

const COLS: Array<{ id: TaskStatus; label: string }> = [
  { id: "backlog", label: "Backlog" },
  { id: "todo", label: "To Do" },
  { id: "in_progress", label: "In Progress" },
  { id: "done", label: "Done" },
];

export function TasksView({ onEditTask, onNewTask }: { onEditTask: (t: Task) => void; onNewTask: () => void }) {
  const data = useMomentumStore((s) => s.data);
  const toggleTaskDone = useMomentumStore((s) => s.toggleTaskDone);
  const toggleSubtask = useMomentumStore((s) => s.toggleSubtask);
  const updateTask = useMomentumStore((s) => s.updateTask);
  const deleteTask = useMomentumStore((s) => s.deleteTask);
  const runPlanner = useMomentumStore((s) => s.runPlanner);
  const setFocusTaskId = useMomentumStore((s) => s.setFocusTaskId);
  const setRoute = useMomentumStore((s) => s.setRoute);

  const [mode, setMode] = useState<"list" | "kanban">("list");
  const [filter, setFilter] = useState<"active" | "deadlines" | "done" | "archived" | "all">("active");
  const [search, setSearch] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const today = toISODate();

  const filtered = data.tasks.filter((t) => {
    if (filter === "archived") return t.archived;
    if (t.archived) return false;
    if (filter === "active" && t.status === "done") return false;
    if (filter === "done" && t.status !== "done") return false;
    if (filter === "deadlines" && (!t.isDeadline || t.status === "done")) return false;
    if (search && !`${t.title} ${t.category} ${t.notes}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => (a.dueDate || "9999").localeCompare(b.dueDate || "9999") || b.priority - a.priority);

  return (
    <div>
      <PageHeader
        title="Tasks & Deadlines"
        subtitle={`${data.tasks.filter((t) => !t.archived && t.status !== "done").length} active · ${data.tasks.filter((t) => t.status === "done").length} completed`}
        actions={
          <>
            <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-input)] p-0.5">
              {(["list", "kanban"] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={`rounded-[3px] px-2.5 py-1 text-[12px] capitalize ${mode === m ? "bg-[var(--bg-elevated)] text-[var(--text)]" : "text-[var(--text-muted)]"}`}>
                  {m}
                </button>
              ))}
            </div>
            <Button variant="secondary" size="sm" onClick={runPlanner}><Sparkles size={13} /> Auto-Plan</Button>
            <Button variant="primary" size="sm" onClick={onNewTask}><Plus size={13} /> New Quest</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-input)] p-0.5">
          {(["active", "deadlines", "done", "archived", "all"] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} className={`rounded-[3px] px-2.5 py-1 text-[12px] capitalize ${filter === f ? "bg-[var(--bg-elevated)] text-[var(--text)]" : "text-[var(--text-muted)]"}`}>
              {f}
            </button>
          ))}
        </div>
        <div className="relative min-w-[210px]">
          <Search size={13} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search quests..." className="w-full ps-8" />
        </div>
      </div>

      {mode === "kanban" ? (
        <div className="grid grid-cols-1 overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border)] md:grid-cols-4">
          {COLS.map((col) => {
            const items = filtered.filter((t) => t.status === col.id);
            return (
              <div
                key={col.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (!dragId) return;
                  const target = data.tasks.find((x) => x.id === dragId);
                  if (!target) return;
                  if (col.id === "done" && target.status !== "done") toggleTaskDone(dragId);
                  else updateTask(dragId, { status: col.id });
                  setDragId(null);
                }}
                className="flex min-h-[300px] flex-col gap-2 border-b border-[var(--border)] bg-[var(--bg-surface)] p-3.5 md:border-b-0 md:border-e md:last:border-e-0"
              >
                <div className="kicker flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span>{col.label}</span>
                  <span>{items.length}</span>
                </div>
                {items.map((t) => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={() => setDragId(t.id)}
                    className="cursor-grab rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-elevated)] p-3 hover:border-[var(--border-strong)]"
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <Badge>{PRIORITY_META[t.priority].short}</Badge>
                      <button type="button" onClick={() => onEditTask(t)} className="text-[var(--text-muted)] hover:text-[var(--text)]"><Edit3 size={12} /></button>
                    </div>
                    <div className="text-[13px] font-medium">{t.title}</div>
                    <div className="font-mono mt-1.5 text-[10.5px] text-[var(--text-muted)]">{formatHours(t.estimatedHours)} {t.dueDate ? `· ${t.dueDate.slice(5)}` : ""}</div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface">
          <EmptyState
            icon={<Plus size={18} />}
            title="No matching quests"
            description="Create a new quest or adjust your search and filter."
            action={<Button variant="primary" onClick={onNewTask}>Create Quest</Button>}
          />
        </div>
      ) : (
        <div className="surface px-3">
          {filtered.map((t) => {
            const pm = PRIORITY_META[t.priority];
            const diff = t.dueDate ? diffDaysISO(today, t.dueDate) : null;
            return (
              <div key={t.id} className={`flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-2 py-3 last:border-b-0 hover:bg-[var(--bg-hover)] ${t.status === "done" ? "opacity-50" : ""}`}>
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="mt-1 h-4 w-[2px] shrink-0" style={{ backgroundColor: pm.color }} />
                  <QuestCircle checked={t.status === "done"} onClick={() => toggleTaskDone(t.id)} label={`Complete ${t.title}`} />
                  <div className="min-w-0 flex-1">
                    <div className={`text-[13.5px] font-medium ${t.status === "done" ? "line-through" : ""}`}>{t.title}</div>
                    <div className="font-mono mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--text-muted)]">
                      <Badge>{pm.short}</Badge>
                      {t.isDeadline && <Badge tone="danger">Deadline</Badge>}
                      <Badge>{t.category}</Badge>
                      <span>{formatHours(t.estimatedHours)}</span>
                      {t.dueDate && (
                        <span className={diff !== null && diff < 0 && t.status !== "done" ? "text-[var(--danger)]" : ""}>
                          {formatDisplayDate(t.dueDate, data.settings.calendar, data.settings.language)} ({formatRelativeDays(diff ?? 0, data.settings.language)})
                        </span>
                      )}
                    </div>
                    {t.subtasks.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {t.subtasks.map((sub) => (
                          <label key={sub.id} className={`flex cursor-pointer items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] ${sub.done ? "line-through opacity-55" : ""}`}>
                            <input type="checkbox" checked={sub.done} onChange={() => toggleSubtask(t.id, sub.id)} className="h-3 w-3 accent-[var(--accent)]" />
                            {sub.title}
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => { setFocusTaskId(t.id); setRoute("focus"); }} className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]" title="Focus"><Play size={13} /></button>
                  <button type="button" onClick={() => onEditTask(t)} className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]" title="Edit"><Edit3 size={13} /></button>
                  <button type="button" onClick={() => updateTask(t.id, { archived: !t.archived })} className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text)]" title="Archive"><Archive size={13} /></button>
                  <button type="button" onClick={() => deleteTask(t.id)} className="grid h-7 w-7 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--danger)]" title="Delete"><Trash2 size={13} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
