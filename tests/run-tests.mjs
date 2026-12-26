import * as migrations from "./migrations.test.mjs";
import * as date from "./date.test.mjs";
import * as planner from "./planner.test.mjs";
import * as habits from "./habits.test.mjs";
import * as rpg from "./rpg.test.mjs";
import * as exportTest from "./export.test.mjs";

const suites = [
  ["Migrations & Storage Integrity", migrations.run],
  ["Date & Gregorian↔Jalali Conversion", date.run],
  ["Smart Scheduling Engine", planner.run],
  ["Habit Engine & Streaks", habits.run],
  ["RPG Progression & Anti-Abuse XP", rpg.run],
  ["RFC 5545 ICS Export", exportTest.run]
];

let passed = 0;
let failed = 0;

for (const [name, fn] of suites) {
  try {
    fn();
    console.log(`PASS  ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL  ${name}`);
    console.error(err);
    failed++;
  }
}

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
