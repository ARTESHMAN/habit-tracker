import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ACCENT_PRESETS } from "@/core/constants";
import { useMomentumStore } from "@/store/useMomentumStore";
import type { RouteId, Task } from "@/types/momentum";
import { AppShell } from "@/components/layout/AppShell";
import { TaskModal } from "@/components/TaskModal";
import { ToastStack } from "@/components/ui/Primitives";
import { DashboardView } from "@/views/DashboardView";
import { TasksView } from "@/views/TasksView";
import { HabitsView } from "@/views/HabitsView";
import { PlannerView } from "@/views/PlannerView";
import { CalendarView } from "@/views/CalendarView";
import { FocusView } from "@/views/FocusView";
import { ProjectsView } from "@/views/ProjectsView";
import { GoalsView } from "@/views/GoalsView";
import { SkillsView } from "@/views/SkillsView";
import { RpgView } from "@/views/RpgView";
import { AnalyticsView } from "@/views/AnalyticsView";
import { JournalView } from "@/views/JournalView";
import { AiAssistantView } from "@/views/AiAssistantView";
import { SettingsView } from "@/views/SettingsView";

const VALID_ROUTES: RouteId[] = [
  "dashboard", "tasks", "habits", "planner", "calendar", "focus",
  "projects", "goals", "skills", "rpg", "analytics", "journal", "ai", "settings",
];

export function App() {
  const settings = useMomentumStore((s) => s.data.settings);
  const route = useMomentumStore((s) => s.route);
  const setRoute = useMomentumStore((s) => s.setRoute);
  const migratedFrom = useMomentumStore((s) => s.migratedFrom);
  const pushToast = useMomentumStore((s) => s.pushToast);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  useEffect(() => {
    const syncHash = () => {
      const h = window.location.hash.replace(/^#/, "") as RouteId;
      if (VALID_ROUTES.includes(h)) setRoute(h);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [setRoute]);

  useEffect(() => {
    if (migratedFrom) pushToast(`Migrated existing data safely from ${migratedFrom}`, "success");
  }, [migratedFrom, pushToast]);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", settings.theme);
    root.setAttribute("data-radius", settings.radius);
    root.lang = settings.language === "fa" ? "fa" : "en";
    root.dir = settings.language === "fa" ? "rtl" : "ltr";
    const p = ACCENT_PRESETS.find((x) => x.id === settings.accent) ?? ACCENT_PRESETS[0];
    root.style.setProperty("--accent", p.hex);
    root.style.setProperty("--accent-hover", p.hover);
    root.style.setProperty("--accent-ink", p.ink);
    root.style.setProperty("--accent-soft", p.soft);
    root.style.setProperty("--accent-border", p.hex + "47");
    document.title = `${settings.appName || "Momentum"} — Personal OS`;
  }, [settings]);

  const openNewTask = () => {
    setEditingTask(null);
    setTaskModalOpen(true);
  };
  const openEditTask = (t: Task) => {
    setEditingTask(t);
    setTaskModalOpen(true);
  };

  const renderView = () => {
    switch (route) {
      case "tasks": return <TasksView onEditTask={openEditTask} onNewTask={openNewTask} />;
      case "habits": return <HabitsView />;
      case "planner": return <PlannerView />;
      case "calendar": return <CalendarView />;
      case "focus": return <FocusView />;
      case "projects": return <ProjectsView />;
      case "goals": return <GoalsView />;
      case "skills": return <SkillsView />;
      case "rpg": return <RpgView />;
      case "analytics": return <AnalyticsView />;
      case "journal": return <JournalView />;
      case "ai": return <AiAssistantView />;
      case "settings": return <SettingsView />;
      default: return <DashboardView onNewTask={openNewTask} />;
    }
  };

  return (
    <AppShell onNewTask={openNewTask}>
      <motion.div
        key={route}
        initial={{ opacity: 0.92, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.14 }}
      >
        {renderView()}
      </motion.div>
      <TaskModal open={taskModalOpen} task={editingTask} onClose={() => setTaskModalOpen(false)} />
      <ToastStack />
    </AppShell>
  );
}
