import { useState } from "react";
import { Sparkles, Wand2 } from "lucide-react";
import {
  analyzeWeeklyWithAI,
  parseHabitWithAI,
  planGoalWithAI,
  type GoalPlanDraft,
  type ParsedHabitDraft,
  type WeeklyAnalysisResult,
} from "@/services/ai";
import { useMomentumStore } from "@/store/useMomentumStore";
import { Badge, Button, Kicker, PageHeader } from "@/components/ui/Primitives";

export function AiAssistantView() {
  const data = useMomentumStore((s) => s.data);
  const addHabit = useMomentumStore((s) => s.addHabit);
  const addTask = useMomentumStore((s) => s.addTask);
  const pushToast = useMomentumStore((s) => s.pushToast);

  const [habitPrompt, setHabitPrompt] = useState("");
  const [habitDraft, setHabitDraft] = useState<ParsedHabitDraft | null>(null);
  const [goalPrompt, setGoalPrompt] = useState("");
  const [goalDraft, setGoalDraft] = useState<GoalPlanDraft | null>(null);
  const [analysis, setAnalysis] = useState<WeeklyAnalysisResult | null>(null);
  const [loading, setLoading] = useState("");

  const backend = data.settings.aiBackendUrl;

  return (
    <div>
      <PageHeader
        title="AI Assistant"
        subtitle={
          backend
            ? `Connected to ${backend} (server-side proxy keeps API keys private)`
            : "Running in local heuristic mode — optional FastAPI + Ollama/LLM server can be configured in Settings"
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="surface flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between">
            <Kicker>Natural Language Habit</Kicker>
            <Badge tone={backend ? "cyan" : "neutral"}>{backend ? "AI Proxy" : "Local Parser"}</Badge>
          </div>
          <input
            value={habitPrompt}
            onChange={(e) => setHabitPrompt(e.target.value)}
            placeholder='e.g. "Read 25 pages every day" or "Gym 4 times a week"'
          />
          <Button
            variant="secondary"
            size="sm"
            disabled={!habitPrompt.trim() || loading === "habit"}
            onClick={async () => {
              setLoading("habit");
              setHabitDraft(await parseHabitWithAI(backend, habitPrompt));
              setLoading("");
            }}
          >
            <Wand2 size={13} /> {loading === "habit" ? "Parsing..." : "Parse Habit"}
          </Button>
          {habitDraft && (
            <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3 text-[12.5px]">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone="lime">{habitDraft.source}</Badge>
                <Badge>{habitDraft.category}</Badge>
                <Badge>{habitDraft.frequency}</Badge>
                <Badge>{habitDraft.type} ({habitDraft.targetValue} {habitDraft.unit})</Badge>
              </div>
              <div className="font-medium">{habitDraft.title}</div>
              <Button variant="primary" size="sm" onClick={() => { addHabit(habitDraft); pushToast("Habit added", "success"); setHabitDraft(null); setHabitPrompt(""); }}>
                Add to Habits
              </Button>
            </div>
          )}
        </section>

        <section className="surface flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between">
            <Kicker>Goal → Actionable Plan</Kicker>
            <Badge tone={backend ? "cyan" : "neutral"}>{backend ? "AI Proxy" : "Local Planner"}</Badge>
          </div>
          <input
            value={goalPrompt}
            onChange={(e) => setGoalPrompt(e.target.value)}
            placeholder='e.g. "Pass Operating Systems Final Exam"'
          />
          <Button
            variant="secondary"
            size="sm"
            disabled={!goalPrompt.trim() || loading === "goal"}
            onClick={async () => {
              setLoading("goal");
              setGoalDraft(await planGoalWithAI(backend, goalPrompt));
              setLoading("");
            }}
          >
            <Sparkles size={13} /> {loading === "goal" ? "Generating..." : "Generate Action Plan"}
          </Button>
          {goalDraft && (
            <div className="flex flex-col gap-2 border-t border-[var(--border)] pt-3 text-[12.5px]">
              {goalDraft.tasks.map((t, i) => (
                <div key={i} className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-1.5">
                  <span className="truncate">{t.title}</span>
                  <span className="font-mono text-[10.5px] text-[var(--text-muted)]">{t.estimatedHours}h · {t.dueDate}</span>
                </div>
              ))}
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  for (const t of goalDraft.tasks) addTask({ ...t, category: "Goal", isDeadline: true });
                  pushToast(`Added ${goalDraft.tasks.length} quests`, "success");
                  setGoalDraft(null);
                  setGoalPrompt("");
                }}
              >
                Import All as Quests
              </Button>
            </div>
          )}
        </section>

        <section className="surface flex flex-col gap-3 p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <Kicker>Weekly Performance Analysis & Schedule Audit</Kicker>
            <Button
              variant="primary"
              size="sm"
              disabled={loading === "weekly"}
              onClick={async () => {
                setLoading("weekly");
                setAnalysis(await analyzeWeeklyWithAI(backend, data));
                setLoading("");
              }}
            >
              <Sparkles size={13} /> {loading === "weekly" ? "Analyzing..." : "Analyze My Week"}
            </Button>
          </div>
          {analysis ? (
            <div className="flex flex-col gap-3 text-[13px]">
              <p className="text-[var(--text-secondary)]">{analysis.summary}</p>
              {analysis.scheduleRisks.length > 0 && (
                <div className="border-s-2 border-[var(--warning)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
                  <div className="kicker mb-1 text-[var(--warning)]">Schedule Risks</div>
                  <ul className="list-disc space-y-1 ps-5 text-[12.5px]">{analysis.scheduleRisks.map((r, i) => <li key={i}>{r}</li>)}</ul>
                </div>
              )}
              <div>
                <div className="kicker mb-1">Recommendations</div>
                <ul className="list-disc space-y-1 ps-5 text-[12.5px] text-[var(--text-secondary)]">{analysis.recommendations.map((r, i) => <li key={i}>{r}</li>)}</ul>
              </div>
            </div>
          ) : (
            <p className="text-[12.5px] text-[var(--text-muted)]">Click "Analyze My Week" for consistency insights, overload detection, and tailored next steps.</p>
          )}
        </section>
      </div>
    </div>
  );
}
