import { toISODate, diffDaysISO } from "../utils/date.js";

/**
 * Browser Notification helper + reminder checks.
 */

export function canUseNotifications() {
  return typeof window !== "undefined" && "Notification" in window;
}

export async function requestNotificationPermission() {
  if (!canUseNotifications()) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}

export function sendBrowserNotification(title, body, { enabled = true } = {}) {
  if (!enabled || !canUseNotifications() || Notification.permission !== "granted") return false;
  try {
    new Notification(title, { body });
    return true;
  } catch {
    return false;
  }
}

export function computePendingReminders(state, todayISO = toISODate()) {
  const items = [];
  const prefs = state.settings?.notifications || {};

  if (prefs.deadlines !== false) {
    for (const t of state.tasks) {
      if (t.archived || t.status === "done" || !t.dueDate) continue;
      const diff = diffDaysISO(todayISO, t.dueDate);
      if (diff < 0) {
        items.push({ type: "deadline", severity: "danger", text: `Overdue: ${t.title} (${Math.abs(diff)}d ago)` });
      } else if (diff === 0) {
        items.push({ type: "deadline", severity: "warning", text: `Due today: ${t.title}` });
      } else if (diff === 1 && t.isDeadline) {
        items.push({ type: "deadline", severity: "info", text: `Due tomorrow: ${t.title}` });
      }
    }
  }

  if (prefs.habits !== false) {
    const remainingHabits = state.habits.filter((h) => !h.paused && !(h.completedDates || []).includes(todayISO));
    if (remainingHabits.length > 0) {
      items.push({ type: "habit", severity: "info", text: `${remainingHabits.length} habit(s) remaining today` });
    }
  }

  return items;
}
