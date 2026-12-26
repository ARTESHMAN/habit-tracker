export function uid(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatHours(h: number): string {
  const r = Math.round((Number(h) || 0) * 10) / 10;
  return `${r}h`;
}

export function formatMinutes(mins: number): string {
  const total = Math.max(0, Math.round(Number(mins) || 0));
  if (total < 60) return `${total}m`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function formatTimerSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return hrs > 0 ? `${p(hrs)}:${p(mins)}:${p(rem)}` : `${p(mins)}:${p(rem)}`;
}

export function formatRelativeDays(diff: number, lang = "en"): string {
  if (lang === "fa") {
    if (diff < 0) return `${Math.abs(diff)} روز گذشته`;
    if (diff === 0) return "امروز";
    if (diff === 1) return "فردا";
    return `${diff} روز دیگر`;
  }
  if (diff < 0) return `${Math.abs(diff)}d overdue`;
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return `In ${diff}d`;
}

export function roundHalf(val: number): number {
  return Math.round((Number(val) || 0) * 2) / 2;
}

export function csvEscape(v: unknown): string {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadFile(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 150);
}

export function safeUrl(raw: string): string {
  if (!raw) return "";
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.href.replace(/\/$/, "") : "";
  } catch {
    return "";
  }
}
