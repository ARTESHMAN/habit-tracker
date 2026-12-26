import { useEffect, useState } from "react";
import { Check, Maximize2, Pause, Play, RotateCcw } from "lucide-react";
import { formatMinutes, formatTimerSeconds } from "@/core/format";
import { playComplete } from "@/services/audio";
import { useMomentumStore } from "@/store/useMomentumStore";
import { Badge, Button, Kicker, PageHeader } from "@/components/ui/Primitives";

export function FocusView() {
  const data = useMomentumStore((s) => s.data);
  const focusTaskId = useMomentumStore((s) => s.focusTaskId);
  const setFocusTaskId = useMomentumStore((s) => s.setFocusTaskId);
  const logFocus = useMomentumStore((s) => s.logFocus);
  const mutate = useMomentumStore((s) => s.mutate);

  const [mode, setMode] = useState<"focus" | "short" | "long" | "stopwatch">("focus");
  const [running, setRunning] = useState(false);
  const [sec, setSec] = useState(data.settings.focusMinutes * 60);
  const [distractions, setDistractions] = useState(0);
  const [fs, setFs] = useState(false);

  const planned =
    mode === "short" ? data.settings.shortBreakMinutes * 60 : mode === "long" ? data.settings.longBreakMinutes * 60 : data.settings.focusMinutes * 60;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setSec((prev) => {
        if (mode === "stopwatch") return prev + 1;
        if (prev <= 1) {
          setRunning(false);
          playComplete(data.settings.soundEnabled);
          if (mode === "focus") {
            logFocus({ taskId: focusTaskId, mode: "focus", plannedMin: data.settings.focusMinutes, actualMin: data.settings.focusMinutes, distractions, note: "" });
            setDistractions(0);
          }
          return planned;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running, mode, planned, data.settings.focusMinutes, data.settings.soundEnabled, focusTaskId, distractions, logFocus]);

  const switchMode = (m: typeof mode) => {
    setRunning(false);
    setMode(m);
    setDistractions(0);
    setSec(m === "stopwatch" ? 0 : m === "short" ? data.settings.shortBreakMinutes * 60 : m === "long" ? data.settings.longBreakMinutes * 60 : data.settings.focusMinutes * 60);
  };

  const r = 112;
  const circ = 2 * Math.PI * r;
  const ratio = mode === "stopwatch" ? (sec % 3600) / 3600 : planned > 0 ? sec / planned : 0;
  const offset = circ * (1 - ratio);

  return (
    <div>
      <PageHeader
        title="Focus Engine"
        subtitle={`${formatMinutes(data.focusHistory.reduce((s, f) => s + f.actualMin, 0))} lifetime focused`}
        actions={<Button variant="secondary" size="sm" onClick={() => setFs((v) => !v)}><Maximize2 size={13} /> {fs ? "Exit" : "Fullscreen"}</Button>}
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.45fr_0.95fr]">
        <section className={`surface flex flex-col items-center gap-6 px-6 py-10 ${fs ? "fixed inset-0 z-50 justify-center rounded-none border-0 bg-[var(--bg-app)]" : ""}`}>
          <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg-input)] p-0.5">
            {(["focus", "short", "long", "stopwatch"] as const).map((m) => (
              <button key={m} type="button" onClick={() => switchMode(m)} className={`rounded-[3px] px-3 py-1 text-[12px] capitalize ${mode === m ? "bg-[var(--bg-elevated)] text-[var(--text)]" : "text-[var(--text-muted)]"}`}>
                {m === "focus" ? "Pomodoro" : m === "short" ? "Short Break" : m === "long" ? "Long Break" : "Stopwatch"}
              </button>
            ))}
          </div>

          <div className="relative h-[250px] w-[250px]">
            <svg viewBox="0 0 250 250" className="h-full w-full -rotate-90">
              <circle cx="125" cy="125" r={r} fill="none" stroke="var(--border-strong)" strokeWidth="3" />
              <circle cx="125" cy="125" r={r} fill="none" stroke={mode === "short" || mode === "long" ? "var(--accent-2)" : "var(--accent)"} strokeWidth="3.5" strokeDasharray={circ} strokeDashoffset={offset} className="transition-all duration-300" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-[46px] font-medium tracking-[-0.04em]">{formatTimerSeconds(sec)}</span>
              <span className="kicker mt-1">{running ? "Active" : "Paused / Ready"}</span>
            </div>
          </div>

          <select value={focusTaskId} onChange={(e) => setFocusTaskId(e.target.value)} className="w-full max-w-[360px]">
            <option value="">General Focus Session</option>
            {data.tasks.filter((t) => !t.archived && t.status !== "done").map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </select>

          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="primary" size="lg" onClick={() => setRunning((v) => !v)}>
              {running ? <><Pause size={15} /> Pause</> : <><Play size={15} /> Start</>}
            </Button>
            <Button variant="secondary" onClick={() => switchMode(mode)}><RotateCcw size={14} /> Reset</Button>
            <Button
              variant="ghost"
              onClick={() => {
                const actualMin = Math.max(1, Math.round((mode === "stopwatch" ? sec : planned - sec) / 60));
                logFocus({ taskId: focusTaskId, mode: mode === "stopwatch" ? "stopwatch" : "focus", plannedMin: Math.round(planned / 60), actualMin, distractions, note: "" });
                switchMode(mode);
              }}
            >
              <Check size={14} /> Finish & Log
            </Button>
            <Button variant="danger" size="sm" onClick={() => setDistractions((d) => d + 1)}>+ Distraction ({distractions})</Button>
            {fs && <Button variant="ghost" onClick={() => setFs(false)}>Exit Fullscreen</Button>}
          </div>

          <div className="grid w-full max-w-[360px] grid-cols-3 gap-3">
            <label className="flex flex-col gap-1"><span className="kicker">Focus</span><input type="number" min={1} max={180} value={data.settings.focusMinutes} onChange={(e) => mutate((d) => { d.settings.focusMinutes = Math.max(1, Number(e.target.value) || 25); })} /></label>
            <label className="flex flex-col gap-1"><span className="kicker">Short</span><input type="number" min={1} max={60} value={data.settings.shortBreakMinutes} onChange={(e) => mutate((d) => { d.settings.shortBreakMinutes = Math.max(1, Number(e.target.value) || 5); })} /></label>
            <label className="flex flex-col gap-1"><span className="kicker">Long</span><input type="number" min={1} max={90} value={data.settings.longBreakMinutes} onChange={(e) => mutate((d) => { d.settings.longBreakMinutes = Math.max(1, Number(e.target.value) || 15); })} /></label>
          </div>
        </section>

        <section className="surface p-5">
          <div className="mb-3 flex items-center justify-between">
            <Kicker>Session History</Kicker>
            <Badge tone="lime">{data.focusHistory.length} logged</Badge>
          </div>
          {data.focusHistory.length === 0 ? (
            <p className="text-[12.5px] text-[var(--text-muted)]">Complete a session to track real study time and earn XP.</p>
          ) : (
            <div className="flex max-h-[440px] flex-col overflow-y-auto">
              {data.focusHistory.slice(0, 30).map((f) => (
                <div key={f.id} className="flex items-center justify-between border-b border-[var(--border-subtle)] py-2.5 last:border-b-0 text-[12.5px]">
                  <span className="truncate">{data.tasks.find((t) => t.id === f.taskId)?.title || "General Focus"}</span>
                  <div className="flex items-center gap-1.5">
                    <Badge tone="cyan">{formatMinutes(f.actualMin)}</Badge>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">{f.date}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
