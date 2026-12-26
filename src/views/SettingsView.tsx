import { useState } from "react";
import { Download, RotateCcw, Upload } from "lucide-react";
import { ACCENT_PRESETS } from "@/core/constants";
import { migrateAnyPayload } from "@/core/migrations";
import { validateImportPayload } from "@/core/schema";
import { exportICSFile, exportJSONFile } from "@/services/export";
import { useMomentumStore } from "@/store/useMomentumStore";
import type { CalendarMode, LanguageId, RadiusId, ThemeId } from "@/types/momentum";
import { Button, Kicker, Modal, PageHeader } from "@/components/ui/Primitives";

export function SettingsView() {
  const data = useMomentumStore((s) => s.data);
  const mutate = useMomentumStore((s) => s.mutate);
  const replaceAll = useMomentumStore((s) => s.replaceAll);
  const resetAll = useMomentumStore((s) => s.resetAll);
  const pushToast = useMomentumStore((s) => s.pushToast);

  const [preview, setPreview] = useState<{ format: string; summary: any; state: any } | null>(null);

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ""));
        const val = validateImportPayload(parsed);
        if (!val.valid) { pushToast(val.issues.join(" "), "error"); return; }
        const mig = migrateAnyPayload(parsed);
        setPreview({ format: val.format, summary: val.summary, state: mig.state });
      } catch {
        pushToast("Invalid JSON backup file", "error");
      }
    };
    reader.readAsText(file);
  };

  return (
    <div>
      <PageHeader title="Settings & Data Center" subtitle="Appearance, localization, optional AI server, and safe backups" />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="surface flex flex-col gap-3.5 p-5">
          <Kicker>Appearance & Preferences</Kicker>
          <label className="flex flex-col gap-1"><span className="kicker">App Name</span><input value={data.settings.appName} onChange={(e) => mutate((d) => { d.settings.appName = e.target.value || "Momentum"; })} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className="kicker">Theme</span>
              <select value={data.settings.theme} onChange={(e) => mutate((d) => { d.settings.theme = e.target.value as ThemeId; })}>
                <option value="dark">Obsidian Dark</option>
                <option value="midnight">Midnight</option>
                <option value="forest">Forest</option>
                <option value="light">Editorial Light</option>
              </select>
            </label>
            <label className="flex flex-col gap-1"><span className="kicker">Radius</span>
              <select value={data.settings.radius} onChange={(e) => mutate((d) => { d.settings.radius = e.target.value as RadiusId; })}>
                <option value="sharp">Sharp</option>
                <option value="balanced">Balanced</option>
                <option value="soft">Soft</option>
              </select>
            </label>
            <label className="flex flex-col gap-1"><span className="kicker">Language</span>
              <select value={data.settings.language} onChange={(e) => mutate((d) => { d.settings.language = e.target.value as LanguageId; })}>
                <option value="en">English (LTR)</option>
                <option value="fa">فارسی (RTL)</option>
              </select>
            </label>
            <label className="flex flex-col gap-1"><span className="kicker">Calendar</span>
              <select value={data.settings.calendar} onChange={(e) => mutate((d) => { d.settings.calendar = e.target.value as CalendarMode; })}>
                <option value="gregorian">Gregorian</option>
                <option value="jalali">Jalali (Solar Hijri)</option>
              </select>
            </label>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="kicker">Accent Color</span>
            <div className="flex flex-wrap gap-2">
              {ACCENT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  title={p.label}
                  onClick={() => mutate((d) => { d.settings.accent = p.id; })}
                  className={`h-6 w-6 rounded-[3px] border-2 ${data.settings.accent === p.id ? "border-[var(--text)]" : "border-transparent"}`}
                  style={{ backgroundColor: p.hex }}
                />
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between text-[12.5px]">
            <span>Sound effects</span>
            <input type="checkbox" checked={data.settings.soundEnabled} onChange={(e) => mutate((d) => { d.settings.soundEnabled = e.target.checked; })} className="accent-[var(--accent)]" />
          </label>
        </section>

        <section className="surface flex flex-col gap-3.5 p-5">
          <Kicker>Optional FastAPI / AI Backend</Kicker>
          <p className="text-[12px] text-[var(--text-secondary)]">
            Never put API keys in frontend code. Run the optional Python FastAPI server (supports Ollama local models or any OpenAI-compatible API) and enter its URL here.
          </p>
          <label className="flex flex-col gap-1">
            <span className="kicker">Backend URL (blank = local offline mode)</span>
            <input
              type="url"
              value={data.settings.aiBackendUrl}
              onChange={(e) => mutate((d) => { d.settings.aiBackendUrl = e.target.value.trim(); })}
              placeholder="http://localhost:8000"
            />
          </label>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <label className="flex flex-col gap-1"><span className="kicker">Task Base XP</span><input type="number" min={5} max={200} value={data.settings.xpConfig.taskCompleteBase} onChange={(e) => mutate((d) => { d.settings.xpConfig.taskCompleteBase = Math.max(5, Number(e.target.value) || 25); })} /></label>
            <label className="flex flex-col gap-1"><span className="kicker">Daily XP Cap</span><input type="number" min={100} max={10000} value={data.settings.xpConfig.dailyXpCap} onChange={(e) => mutate((d) => { d.settings.xpConfig.dailyXpCap = Math.max(100, Number(e.target.value) || 1200); })} /></label>
          </div>
        </section>

        <section className="surface flex flex-col gap-3.5 p-5 lg:col-span-2">
          <Kicker>Backup, Restore & Data Integrity</Kicker>
          <div className="font-mono text-[11.5px] text-[var(--text-secondary)]">
            Schema v{data.schemaVersion} · {data.tasks.length} tasks · {data.sessions.length} sessions · {data.habits.length} habits · {data.journal.length} notes
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => exportJSONFile(data)}><Download size={13} /> Export JSON</Button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[12px] font-medium hover:opacity-90">
              <Upload size={13} /> Import JSON (Preview)
              <input type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }} />
            </label>
            <Button variant="secondary" size="sm" onClick={() => exportICSFile(data)}><Download size={13} /> Export .ics</Button>
            <Button variant="danger" size="sm" onClick={() => { if (confirm("Reset all local data? You can undo right after.")) resetAll(); }}>
              <RotateCcw size={13} /> Factory Reset
            </Button>
          </div>
        </section>
      </div>

      <Modal open={Boolean(preview)} title="Preview Backup Import" onClose={() => setPreview(null)}>
        {preview && (
          <div className="flex flex-col gap-3 text-[12.5px]">
            <p className="text-[var(--text-secondary)]">Detected format: <strong>{preview.format}</strong></p>
            <pre className="font-mono rounded border border-[var(--border)] bg-[var(--bg-input)] p-3 text-[11.5px]">
{`Tasks/Deadlines: ${preview.summary.tasks}
Sessions:        ${preview.summary.sessions}
Habits:          ${preview.summary.habits}
Projects:        ${preview.summary.projects}
Goals:           ${preview.summary.goals}
Skills:          ${preview.summary.skills}
Journal:         ${preview.summary.journal}`}
            </pre>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setPreview(null)}>Cancel</Button>
              <Button variant="primary" onClick={() => { replaceAll(preview.state); pushToast("Backup imported safely", "success"); setPreview(null); }}>Confirm Import</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
