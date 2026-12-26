export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function toISODate(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function isValidISODate(str: unknown): str is string {
  if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function parseISODate(iso: string): Date {
  if (!isValidISODate(iso)) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return now;
  }
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO);
  const b = parseISODate(toISO);
  return Math.round(
    (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) /
      86400000,
  );
}

export function getWeekday(iso: string): number {
  return parseISODate(iso).getDay();
}

export function getWeekStartISO(iso: string, weekStartsOn = 1): string {
  const diff = (getWeekday(iso) - weekStartsOn + 7) % 7;
  return addDaysISO(iso, -diff);
}

export function getMonthKey(iso: string): string {
  return (iso || toISODate()).slice(0, 7);
}

export function getDateRangeISO(startISO: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDaysISO(startISO, i));
}

export function timeToMinutes(hhmm: string): number {
  if (!/^\d{1,2}:\d{2}$/.test(hhmm)) return 0;
  const [h, m] = hhmm.split(":").map(Number);
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function minutesToTime(mins: number): string {
  const c = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(c / 60))}:${pad2(c % 60)}`;
}

// Verified Gregorian <-> Jalali (Solar Hijri) arithmetic
const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394,
  2456, 3178,
];
const J_MONTHS_EN = [
  "Farvardin", "Ordibehesht", "Khordad", "Tir", "Mordad", "Shahrivar",
  "Mehr", "Aban", "Azar", "Dey", "Bahman", "Esfand",
];
const J_MONTHS_FA = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند",
];
const G_MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WD_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WD_FA = ["یک", "دو", "سه", "چهار", "پنج", "جمعه", "شنبه"];

const idiv = (a: number, b: number) => ~~(a / b);
const imod = (a: number, b: number) => a - ~~(a / b) * b;

function jalCal(jy: number) {
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  let jm = 0;
  let jump = 0;
  for (let i = 1; i < BREAKS.length; i++) {
    jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ += idiv(jump, 33) * 8 + idiv(imod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;
  leapJ += idiv(n, 33) * 8 + idiv(imod(n, 33) + 3, 4);
  if (imod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
  const leapG = idiv(gy, 4) - idiv((idiv(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;
  if (jump - n < 6) n = n - jump + idiv(jump + 4, 33) * 33;
  let leap = imod(imod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;
  return { leap, gy, march };
}

function g2d(gy: number, gm: number, gd: number) {
  let d = idiv((gy + idiv(gm - 8, 6) + 100100) * 1461, 4) + idiv(153 * imod(gm + 9, 12) + 2, 5) + gd - 34840408;
  d -= idiv(idiv(gy + 100100 + idiv(gm - 8, 6), 100) * 3, 4) - 752;
  return d;
}

function d2g(jdn: number) {
  let j = 4 * jdn + 139361631;
  j += idiv(idiv(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = idiv(imod(j, 1461), 4) * 5 + 308;
  const gd = idiv(imod(i, 153), 5) + 1;
  const gm = imod(idiv(i, 153), 12) + 1;
  const gy = idiv(j, 1461) - 100100 + idiv(8 - gm, 6);
  return { gy, gm, gd };
}

export function gregorianToJalali(gy: number, gm: number, gd: number) {
  const jdn = g2d(gy, gm, gd);
  const gYear = d2g(jdn).gy;
  let jy = gYear - 621;
  const r = jalCal(jy);
  let k = jdn - g2d(gYear, 3, r.march);
  if (k >= 0) {
    if (k <= 185) return { jy, jm: 1 + idiv(k, 31), jd: imod(k, 31) + 1 };
    k -= 186;
  } else {
    jy -= 1;
    k += 179 + (r.leap === 1 ? 1 : 0);
  }
  return { jy, jm: 7 + idiv(k, 30), jd: imod(k, 30) + 1 };
}

export function jalaliToGregorian(jy: number, jm: number, jd: number) {
  const r = jalCal(jy);
  return d2g(g2d(r.gy, 3, r.march) + (jm - 1) * 31 - idiv(jm, 7) * (jm - 7) + jd - 1);
}

export function isJalaliLeapYear(jy: number): boolean {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function isoToJalali(iso: string) {
  const [gy, gm, gd] = iso.split("-").map(Number);
  return gregorianToJalali(gy, gm, gd);
}

export function jalaliToISO(jy: number, jm: number, jd: number): string {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  return `${gy}-${pad2(gm)}-${pad2(gd)}`;
}

export const getJalaliMonthName = (jm: number, lang = "en") =>
  (lang === "fa" ? J_MONTHS_FA : J_MONTHS_EN)[jm - 1] ?? "";
export const getGregorianMonthName = (gm: number) => G_MONTHS_EN[gm - 1] ?? "";
export const getWeekdayShort = (wd: number, lang = "en") =>
  (lang === "fa" ? WD_FA : WD_EN)[wd] ?? "";

export function formatDisplayDate(iso: string, calendar: "gregorian" | "jalali" = "gregorian", lang = "en"): string {
  if (!isValidISODate(iso)) return "";
  if (calendar === "jalali") {
    const j = isoToJalali(iso);
    return `${j.jd} ${getJalaliMonthName(j.jm, lang)} ${j.jy}`;
  }
  const d = parseISODate(iso);
  return `${getGregorianMonthName(d.getMonth() + 1).slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`;
}
