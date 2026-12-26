const DICT = {
  en: {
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
    "nav.settings": "Settings",
    "group.core": "Core",
    "group.plan": "Plan & Focus",
    "group.grow": "Growth & RPG",
    "group.reflect": "Reflect",
    "group.system": "System",
    "status.backlog": "Backlog",
    "status.todo": "To Do",
    "status.in_progress": "In Progress",
    "status.done": "Done",
    "common.save": "Save",
    "common.cancel": "Cancel",
    "common.delete": "Delete",
    "common.edit": "Edit",
    "common.add": "Add",
    "common.today": "Today",
    "common.search": "Search...",
    "common.export": "Export",
    "common.import": "Import"
  },
  fa: {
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
    "nav.journal": "ژورنال و یادداشت",
    "nav.settings": "تنظیمات",
    "group.core": "اصلی",
    "group.plan": "برنامه و تمرکز",
    "group.grow": "رشد و پیشرفت",
    "group.reflect": "بازتاب",
    "group.system": "سیستم",
    "status.backlog": "در صف",
    "status.todo": "انجام شود",
    "status.in_progress": "در حال انجام",
    "status.done": "تکمیل شده",
    "common.save": "ذخیره",
    "common.cancel": "لغو",
    "common.delete": "حذف",
    "common.edit": "ویرایش",
    "common.add": "افزودن",
    "common.today": "امروز",
    "common.search": "جستجو...",
    "common.export": "خروجی",
    "common.import": "ورودی"
  }
};

export function t(key, lang = "en") {
  return DICT[lang]?.[key] || DICT.en[key] || key;
}

export function applyDirection(lang = "en") {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lang === "fa" ? "fa" : "en";
  document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
}
