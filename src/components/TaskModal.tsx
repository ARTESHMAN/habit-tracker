import { useEffect, useState } from "react";
import { toISODate } from "@/core/date";
import { uid } from "@/core/format";
import { useMomentumStore } from "@/store/useMomentumStore";
import type { Recurrence, Task, TaskStatus } from "@/types/momentum";
import { Button, Modal } from "@/components/ui/Primitives";

export function TaskModal({
  open,
  task,
  onClose,
}: {
  open: boolean;
  task: Task | null;
  onClose: () => void;
}) {
  const data = useMomentumStore((s) => s.data);
  const addTask = useMomentumStore((s) => s.addTask);
  const updateTask = useMomentumStore((s) => s.updateTask);
  const pushToast = useMomentumStore((s) => s.pushToast);

  const [title, setTitle] = useState("");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [priority, setPriority] = useState<1 | 2 | 3 | 4>(2);
  const [category, setCategory] = useState("Study");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState(toISODate());
  const [estimatedHours, setEstimatedHours] = useState(2);
  const [projectId, setProjectId] = useState("");
  const [skillId, setSkillId] = useState("");
  const [recurrence, setRecurrence] = useState<Recurrence>("none");
  const [isDeadline, setIsDeadline] = useState(true);
  const [notes, setNotes] = useState("");
  const [subtasksText, setSubtasksText] = useState("");

  useEffect(() => {
    if (!open) return;
    if (task) {
      setTitle(task.title);
      setStatus(task.status);
      setPriority(task.priority);
      setCategory(task.category);
      setStartDate(task.startDate);
      setDueDate(task.dueDate);
      setEstimatedHours(task.estimatedHours);
      setProjectId(task.projectId);
      setSkillId(task.skillId);
      setRecurrence(task.recurrence);
      setIsDeadline(task.isDeadline);
      setNotes(task.notes);
      setSubtasksText(task.subtasks.map((s) => s.title).join("\n"));
    } else {
      setTitle("");
      setStatus("todo");
      setPriority(2);
      setCategory("Study");
      setStartDate("");
      setDueDate(toISODate());
      setEstimatedHours(2);
      setProjectId("");
      setSkillId("");
      setRecurrence("none");
      setIsDeadline(true);
      setNotes("");
      setSubtasksText("");
    }
  }, [open, task]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      pushToast("Enter a task title", "warning");
      return;
    }
    if (startDate && dueDate && startDate > dueDate) {
      pushToast("Start date cannot be after deadline", "warning");
      return;
    }
    const existingSubs = new Map((task?.subtasks || []).map((s) => [s.title.trim(), s]));
    const subtasks = subtasksText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => existingSubs.get(line) ?? { id: uid("sub"), title: line, done: false });

    const payload = {
      title: title.trim(),
      status,
      priority,
      category: category.trim() || "Study",
      startDate,
      dueDate,
      estimatedHours: Math.max(0.5, Number(estimatedHours) || 1),
      projectId,
      skillId,
      recurrence,
      isDeadline,
      notes,
      subtasks,
    };

    if (task) {
      updateTask(task.id, payload);
      pushToast("Updated quest", "success");
    } else {
      addTask(payload);
      pushToast(`Created "${payload.title}"`, "success");
    }
    onClose();
  };

  return (
    <Modal open={open} title={task ? "Edit Quest / Task" : "New Quest / Task"} onClose={onClose} wide>
      <form onSubmit={handleSave} className="flex flex-col gap-3.5">
        <label className="flex flex-col gap-1">
          <span className="kicker">Title *</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. OS Lab Report 4" autoFocus required />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="kicker">Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              <option value="backlog">Backlog</option>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="done">Done</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="kicker">Priority</span>
            <select value={priority} onChange={(e) => setPriority(Number(e.target.value) as 1 | 2 | 3 | 4)}>
              <option value={4}>P1 · Urgent</option>
              <option value={3}>P2 · High</option>
              <option value={2}>P3 · Medium</option>
              <option value={1}>P4 · Low</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="kicker">Category</span>
            <input value={category} onChange={(e) => setCategory(e.target.value)} />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="kicker">Start Date</span>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="kicker">Due Date</span>
            <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="kicker">Est. Hours</span>
            <input type="number" min={0.5} max={200} step={0.5} value={estimatedHours} onChange={(e) => setEstimatedHours(Number(e.target.value))} />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="kicker">Project</span>
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
              <option value="">None</option>
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="kicker">Skill</span>
            <select value={skillId} onChange={(e) => setSkillId(e.target.value)}>
              <option value="">None</option>
              {data.skills.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="kicker">Recurrence</span>
            <select value={recurrence} onChange={(e) => setRecurrence(e.target.value as Recurrence)}>
              <option value="none">One-time</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </label>
        </div>

        <label className="flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)]">
          <input type="checkbox" checked={isDeadline} onChange={(e) => setIsDeadline(e.target.checked)} className="accent-[var(--accent)]" />
          Mark as deadline
        </label>

        <label className="flex flex-col gap-1">
          <span className="kicker">Notes</span>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>

        <label className="flex flex-col gap-1">
          <span className="kicker">Subtasks (one per line)</span>
          <textarea rows={3} value={subtasksText} onChange={(e) => setSubtasksText(e.target.value)} placeholder={"Outline\nDraft\nReview"} />
        </label>

        <div className="flex justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit">{task ? "Save Changes" : "Create Quest"}</Button>
        </div>
      </form>
    </Modal>
  );
}
