/**
 * Timezone-safe date utilities + verified Gregorian <-> Jalali (Solar Hijri) conversion.
 * Based on the well-known Jalaali algorithm (Behdad Esfahbod / jalaali-js arithmetic).
 */

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function toISODate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function isValidISODate(str) {
  if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function parseISODate(iso) {
  if (!isValidISODate(iso)) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return now;
  }
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function addDaysISO(iso, days) {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function diffDaysISO(fromISO, toISO) {
  const a = parseISODate(fromISO);
  const b = parseISODate(toISO);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

export function getWeekday(iso) {
  return parseISODate(iso).getDay(); // 0 = Sun ... 6 = Sat
}

export function getMondayBasedWeekday(iso) {
  return (getWeekday(iso) + 6) % 7; // 0 = Mon ... 6 = Sun
}

export function getWeekStartISO(iso, weekStartsOn = 1) {
  const wd = getWeekday(iso);
  const diff = (wd - weekStartsOn + 7) % 7;
  return addDaysISO(iso, -diff);
}

export function getMonthKey(iso) {
  return String(iso || toISODate()).slice(0, 7);
}

export function getDateRangeISO(startISO, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(addDaysISO(startISO, i));
  }
  return out;
}

export function timeToMinutes(hhmm) {
  if (typeof hhmm !== "string" || !/^\d{1,2}:\d{2}$/.test(hhmm)) return 0;
  const [h, m] = hhmm.split(":").map(Number);
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function minutesToTime(mins, use12h = false) {
  const clamped = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  if (!use12h) return `${pad2(h)}:${pad2(m)}`;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${pad2(m)} ${period}`;
}

export function nowTimeHHMM() {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/* ============================================================================
 * Gregorian <-> Jalali (Solar Hijri) Conversion
 * ============================================================================ */

const JALALI_MONTHS_EN = [
  "Farvardin", "Ordibehesht", "Khordad", "Tir", "Mordad", "Shahrivar",
  "Mehr", "Aban", "Azar", "Dey", "Bahman", "Esfand"
];

const JALALI_MONTHS_FA = [
  "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"
];

const GREG_MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const WEEKDAYS_SHORT_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_SHORT_FA = ["یک", "دو", "سه", "چهار", "پنج", "جمعه", "شنبه"];

function div(a, b) {
  return ~~(a / b);
}

function mod(a, b) {
  return a - ~~(a / b) * b;
}

const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181,
  1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178
];

function jalCal(jy) {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  let jm, jump, leap, leapG, march, n, i;

  if (jy < jp || jy >= BREAKS[bl - 1]) {
    throw new Error(`Invalid Jalali year: ${jy}`);
  }

  for (i = 1; i < bl; i++) {
    jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;

  leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  march = 20 + leapJ - leapG;

  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

function g2d(gy, gm, gd) {
  let d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4)
    + div(153 * mod(gm + 9, 12) + 2, 5)
    + gd - 34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy, jm, jd) {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn) {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  let jm, jd;
  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function gregorianToJalali(gy, gm, gd) {
  return d2j(g2d(gy, gm, gd));
}

export function jalaliToGregorian(jy, jm, jd) {
  return d2g(j2d(jy, jm, jd));
}

export function isJalaliLeapYear(jy) {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function isoToJalali(iso) {
  const [gy, gm, gd] = iso.split("-").map(Number);
  return gregorianToJalali(gy, gm, gd);
}

export function jalaliToISO(jy, jm, jd) {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  return `${gy}-${pad2(gm)}-${pad2(gd)}`;
}

export function getJalaliMonthName(jm, lang = "en") {
  return (lang === "fa" ? JALALI_MONTHS_FA : JALALI_MONTHS_EN)[jm - 1] || "";
}

export function getGregorianMonthName(gm) {
  return GREG_MONTHS_EN[gm - 1] || "";
}

export function getWeekdayShort(wd, lang = "en") {
  return (lang === "fa" ? WEEKDAYS_SHORT_FA : WEEKDAYS_SHORT_EN)[wd] || "";
}

export function formatDisplayDate(iso, calendar = "gregorian", lang = "en") {
  if (!isValidISODate(iso)) return "";
  if (calendar === "jalali") {
    const j = isoToJalali(iso);
    return `${j.jd} ${getJalaliMonthName(j.jm, lang)} ${j.jy}`;
  }
  const d = parseISODate(iso);
  return `${getGregorianMonthName(d.getMonth() + 1).slice(0, 3)} ${d.getDate()}, ${d.getFullYear()}`;
}

export function formatCompactDate(iso, calendar = "gregorian", lang = "en") {
  if (!isValidISODate(iso)) return "";
  if (calendar === "jalali") {
    const j = isoToJalali(iso);
    return `${j.jd} ${getJalaliMonthName(j.jm, lang).slice(0, 6)}`;
  }
  const d = parseISODate(iso);
  return `${getGregorianMonthName(d.getMonth() + 1).slice(0, 3)} ${d.getDate()}`;
}

export function formatDualDate(iso, lang = "en") {
  if (!isValidISODate(iso)) return "";
  const g = formatDisplayDate(iso, "gregorian", "en");
  const j = formatDisplayDate(iso, "jalali", lang);
  return { gregorian: g, jalali: j };
}
