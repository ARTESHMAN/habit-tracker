import assert from "node:assert/strict";
import {
  addDaysISO,
  diffDaysISO,
  isValidISODate,
  gregorianToJalali,
  jalaliToGregorian,
  isoToJalali,
  jalaliToISO,
  isJalaliLeapYear,
  jalaliMonthLength
} from "../js/utils/date.js";

export function run() {
  // Date validity
  assert.equal(isValidISODate("2026-12-26"), true);
  assert.equal(isValidISODate("2026-02-30"), false);
  assert.equal(isValidISODate("not-a-date"), false);

  // Date arithmetic
  assert.equal(addDaysISO("2026-12-26", 6), "2027-01-01");
  assert.equal(addDaysISO("2026-01-01", -1), "2025-12-31");
  assert.equal(diffDaysISO("2026-12-26", "2027-01-01"), 6);
  assert.equal(diffDaysISO("2026-12-26", "2026-12-20"), -6);

  // Verified Gregorian <-> Jalali conversions
  // 2024-03-20 = 1403/01/01 (Nowruz 1403)
  assert.deepEqual(gregorianToJalali(2024, 3, 20), { jy: 1403, jm: 1, jd: 1 });
  assert.deepEqual(jalaliToGregorian(1403, 1, 1), { gy: 2024, gm: 3, gd: 20 });

  // 2025-03-21 = 1404/01/01 (1403 was a leap year with 30 days in Esfand!)
  assert.equal(isJalaliLeapYear(1403), true);
  assert.equal(jalaliMonthLength(1403, 12), 30);
  assert.deepEqual(gregorianToJalali(2025, 3, 21), { jy: 1404, jm: 1, jd: 1 });
  assert.equal(isJalaliLeapYear(1404), false);
  assert.equal(jalaliMonthLength(1404, 12), 29);

  // Round-trip ISO conversion across 400 days
  for (let i = 0; i < 400; i += 7) {
    const iso = addDaysISO("2025-01-01", i);
    const j = isoToJalali(iso);
    assert.equal(jalaliToISO(j.jy, j.jm, j.jd), iso);
  }
}
