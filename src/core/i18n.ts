import type { LanguageId, RouteId } from "@/types/momentum";

const EN: Record<string, string> = {
  "nav.dashboard": "Dashboard",
  "nav.tasks": "Tasks",
  "nav.habits": "Habits",
  "nav.planner": "Smart Planner",
  "nav.calendar": "Calendar",
  "nav.focus": "Focus",
  "nav.projects": "Projects",
  "nav.goals": "Goals",
  "nav.skills": "Skills",
  "nav.rpg": "RPG",
  "nav.analytics": "Analytics",
  "nav.journal": "Journal",
  "nav.ai": "AI Assistant",
  "nav.settings": "Settings",
  "group.core": "Core",
  "group.plan": "Plan & Focus",
  "group.grow": "Growth & RPG",
  "group.reflect": "Reflect",
  "group.system": "System",
};

const FA: Record<string, string> = {
  "nav.dashboard": "داشبورد",
  "nav.tasks": "وظایف",
  "nav.habits": "عادت‌ها",
  "nav.planner": "برنامه‌ریز هوشمند",
  "nav.calendar": "تقویم",
  "nav.focus": "تمرکز",
  "nav.projects": "پروژه‌ها",
  "nav.goals": "اهداف",
  "nav.skills": "مهارت‌ها",
  "nav.rpg": "سیستم RPG",
  "nav.analytics": "تحلیل و آمار",
  "nav.journal": "ژورنال",
  "nav.ai": "دستیار هوش مصنوعی",
  "nav.settings": "تنظیمات",
  "group.core": "اصلی",
  "group.plan": "برنامه و تمرکز",
  "group.grow": "رشد و پیشرفت",
  "group.reflect": "بازتاب",
  "group.system": "سیستم",
};

export function tr(key: string, lang: LanguageId = "en"): string {
  return (lang === "fa" ? FA[key] : EN[key]) ?? EN[key] ?? key;
}

export function routeLabel(route: RouteId, lang: LanguageId = "en"): string {
  return tr(`nav.${route}`, lang);
}
