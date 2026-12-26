import { useEffect, useState, type ReactNode } from "react";
import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CheckSquare,
  ChevronLeft,
  FolderKanban,
  LayoutGrid,
  Menu,
  PenLine,
  Plus,
  Repeat,
  Settings,
  Sparkles,
  Target,
  Timer,
  Trophy,
  Undo2,
  Wand2,
} from "lucide-react";
import { formatDisplayDate, toISODate } from "@/core/date";
import { routeLabel, tr } from "@/core/i18n";
import { getLevelInfo } from "@/engine/rpg";
import { useMomentumStore } from "@/store/useMomentumStore";
import type { RouteId } from "@/types/momentum";
import { Button, Modal } from "@/components/ui/Primitives";

const NAV_GROUPS: Array<{
  key: string;
  items: Array<{ id: RouteId; Icon: typeof LayoutGrid }>;
}> = [
  {
    key: "group.core",
    items: [
      { id: "dashboard", Icon: LayoutGrid },
      { id: "tasks", Icon: CheckSquare },
      { id: "habits", Icon: Repeat },
    ],
  },
  {
    key: "group.plan",
    items: [
      { id: "planner", Icon: Sparkles },
      { id: "calendar", Icon: Calendar },
      { id: "focus", Icon: Timer },
    ],
  },
  {
    key: "group.grow",
    items: [
      { id: "projects", Icon: FolderKanban },
      { id: "goals", Icon: Target },
      { id: "skills", Icon: BookOpen },
      { id: "rpg", Icon: Trophy },
    ],
  },
  {
    key: "group.reflect",
    items: [
      { id: "analytics", Icon: BarChart3 },
      { id: "journal", Icon: PenLine },
      { id: "ai", Icon: Wand2 },
    ],
  },
  { key: "group.system", items: [{ id: "settings", Icon: Settings }] },
];

const MOBILE_NAV: Array<{ id: RouteId; Icon: typeof LayoutGrid; short: string }> = [
  { id: "dashboard", Icon: LayoutGrid, short: "Home" },
  { id: "tasks", Icon: CheckSquare, short: "Tasks" },
  { id: "habits", Icon: Repeat, short: "Habits" },
  { id: "calendar", Icon: Calendar, short: "Cal" },
  { id: "focus", Icon: Timer, short: "Focus" },
];

export function AppShell({
  onNewTask,
  children,
}: {
  onNewTask: () => void;
  children: ReactNode;
}) {
  const data = useMomentumStore((s) => s.data);
  const route = useMomentumStore((s) => s.route);
  const setRoute = useMomentumStore((s) => s.setRoute);
  const mutate = useMomentumStore((s) => s.mutate);
  const undo = useMomentumStore((s) => s.undo);
  const undoStack = useMomentumStore((s) => s.undoStack);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [remOpen, setRemOpen] = useState(false);
  const collapsed = data.settings.sidebarCollapsed;
  const lang = data.settings.language;
  const today = toISODate();
  const lv = getLevelInfo(data.rpg.xp);

  const activeTaskCount = data.tasks.filter((t) => !t.archived && t.status !== "done").length;
  const dueHabitCount = data.habits.filter((h) => !h.paused && !h.completedDates.includes(today)).length;
  const overdueTasks = data.tasks.filter((t) => !t.archived && t.status !== "done" && t.dueDate && t.dueDate < today);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = ((e.target as HTMLElement)?.tagName || "").toLowerCase();
      if (["input", "textarea", "select"].includes(tag) || e.metaKey || e.ctrlKey) return;
      if (e.key === "n") onNewTask();
      if (e.key === "g") setRoute("dashboard");
      if (e.key === "t") setRoute("tasks");
      if (e.key === "c") setRoute("calendar");
      if (e.key === "f") setRoute("focus");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onNewTask, setRoute]);

  const navigate = (r: RouteId) => {
    setRoute(r);
    setMobileOpen(false);
  };

  return (
    <div className="flex min-h-screen w-full bg-[var(--bg-app)]">
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Architectural Rail Sidebar */}
      <aside
        className={`safe-top safe-bottom fixed inset-y-0 start-0 z-40 flex flex-col border-e border-[var(--border)] bg-[var(--bg-rail)] transition-all duration-200 md:sticky md:top-0 md:h-screen md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full rtl:translate-x-full"
        } ${collapsed ? "md:w-[60px]" : "w-[228px]"}`}
      >
        <div className="flex h-[52px] items-center justify-between border-b border-[var(--border)] px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="font-serif text-[22px] italic leading-none text-[var(--text)]">
              M<span className="text-[var(--accent)]">.</span>
            </span>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold">{data.settings.appName || "Momentum"}</div>
                <div className="font-mono text-[8.5px] tracking-[0.14em] text-[var(--text-muted)]">PERSONAL OS 2.0</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => mutate((d) => { d.settings.sidebarCollapsed = !d.settings.sidebarCollapsed; })}
            className="hidden h-6 w-6 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text)] md:grid"
            aria-label="Toggle sidebar"
          >
            <ChevronLeft size={14} className={collapsed ? "rotate-180 transition" : "transition"} />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-2.5 py-4">
          {NAV_GROUPS.map((g) => (
            <div key={g.key} className="flex flex-col gap-0.5">
              {!collapsed && (
                <div className="kicker px-2.5 pb-1.5 text-[9.5px]">{tr(g.key, lang)}</div>
              )}
              {g.items.map(({ id, Icon }) => {
                const active = route === id;
                const badge = id === "tasks" ? activeTaskCount : id === "habits" ? dueHabitCount : 0;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    title={routeLabel(id, lang)}
                    className={`relative flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[12.8px] transition ${
                      collapsed ? "justify-center px-0" : ""
                    } ${
                      active
                        ? "bg-[var(--bg-hover)] font-medium text-[var(--text)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
                    }`}
                  >
                    {active && <span className="absolute inset-y-1.5 start-0 w-[2px] bg-[var(--accent)]" />}
                    <Icon size={15} className={active ? "text-[var(--accent)]" : ""} />
                    {!collapsed && (
                      <>
                        <span className="truncate">{routeLabel(id, lang)}</span>
                        {badge > 0 && (
                          <span className={`font-mono ms-auto text-[10.5px] ${active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"}`}>
                            {badge}
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => navigate("rpg")}
          className="flex items-center gap-2.5 border-t border-[var(--border)] px-3.5 py-3 text-start hover:bg-[var(--bg-hover)]"
        >
          <span className="font-mono rounded-[var(--radius-sm)] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-1 text-[11px] font-semibold text-[var(--accent)]">
            {String(lv.level).padStart(2, "0")}
          </span>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2 text-[11.5px]">
                <strong className="truncate">{lv.title}</strong>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">{lv.intoLevel}/{lv.needed}</span>
              </div>
              <div className="mt-1 h-[2px] w-full bg-white/10">
                <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${lv.pct}%` }} />
              </div>
            </div>
          )}
        </button>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top sticky top-0 z-20 flex min-h-[52px] items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-app)] px-3.5 md:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="grid h-8 w-8 place-items-center rounded text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] md:hidden"
              aria-label="Open menu"
            >
              <Menu size={17} />
            </button>
            <span className="kicker hidden md:inline">MOMENTUM</span>
            <span className="font-mono hidden text-[11px] text-[var(--text-muted)] opacity-50 md:inline">/</span>
            <span className="truncate text-[13px] font-medium">{routeLabel(route, lang)}</span>
            <span className="hidden h-3 w-px bg-[var(--border-strong)] md:inline-block" />
            <span className="font-mono hidden text-[10.5px] text-[var(--text-muted)] md:inline">
              {formatDisplayDate(today, data.settings.calendar, lang)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {undoStack.length > 0 && (
              <Button variant="ghost" size="sm" onClick={undo} title="Undo">
                <Undo2 size={13} />
                <span className="hidden sm:inline">Undo</span>
              </Button>
            )}
            <button
              type="button"
              onClick={() => setRemOpen(true)}
              className="relative grid h-8 w-8 place-items-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
              aria-label="Reminders"
            >
              <Bell size={15} />
              {(overdueTasks.length > 0 || dueHabitCount > 0) && (
                <span className="absolute end-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              )}
            </button>
            <Button variant="ghost" size="sm" onClick={() => navigate("focus")} aria-label="Focus Timer">
              <Timer size={13} />
              <span className="hidden sm:inline">Focus</span>
            </Button>
            <Button variant="primary" size="sm" onClick={onNewTask}>
              <Plus size={13} strokeWidth={2.5} />
              <span className="hidden sm:inline">New Quest</span>
              <span className="sm:hidden">Quest</span>
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pb-24 pt-6 md:px-8 md:pb-16 md:pt-7">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-[var(--border)] bg-[var(--bg-rail)] pt-1.5 md:hidden">
        {MOBILE_NAV.map(({ id, Icon, short }) => {
          const active = route === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigate(id)}
              className={`flex min-w-[56px] flex-col items-center gap-0.5 px-2 py-1 font-mono text-[9.5px] uppercase tracking-wider ${
                active ? "text-[var(--accent)]" : "text-[var(--text-muted)]"
              }`}
            >
              <Icon size={17} />
              <span>{short}</span>
            </button>
          );
        })}
      </nav>

      <Modal open={remOpen} title="Reminders" onClose={() => setRemOpen(false)}>
        <div className="flex flex-col gap-2">
          {overdueTasks.map((t) => (
            <div key={t.id} className="border-s-2 border-[var(--danger)] bg-[var(--bg-elevated)] px-3 py-2 text-[12.5px]">
              Overdue: <strong>{t.title}</strong> ({t.dueDate})
            </div>
          ))}
          {dueHabitCount > 0 && (
            <div className="border-s-2 border-[var(--accent-2)] bg-[var(--bg-elevated)] px-3 py-2 text-[12.5px]">
              {dueHabitCount} active habit(s) remaining today.
            </div>
          )}
          {overdueTasks.length === 0 && dueHabitCount === 0 && (
            <p className="text-[12.5px] text-[var(--text-muted)]">You are completely caught up.</p>
          )}
        </div>
      </Modal>
    </div>
  );
}
