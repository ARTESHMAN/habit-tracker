import assert from "node:assert/strict";
import {
  setHabitValueForDate,
  getHabitProgressOnDate,
  calculateHabitStreaks,
  calculateHabitSuccessRate,
  isHabitDueOnDate,
  buildHeatmapData
} from "../js/engine/habits.js";

export function run() {
  const today = "2026-12-26";

  // 1. Real consecutive streak vs total days
  const habit = {
    id: "h1",
    title: "Read",
    type: "binary",
    frequency: "daily",
    targetValue: 1,
    completedDates: ["2026-12-10", "2026-12-24", "2026-12-25", "2026-12-26"],
    logs: {}
  };
  const streak = calculateHabitStreaks(habit, today);
  assert.equal(streak.current, 3); // NOT 4!
  assert.equal(streak.best, 3);

  // Streak stays alive if today isn't logged yet (yesterday completed)
  const beforeToday = { ...habit, completedDates: ["2026-12-23", "2026-12-24", "2026-12-25"] };
  assert.equal(calculateHabitStreaks(beforeToday, today).current, 3);

  // 2. Quantity-based habit partial vs complete
  let qtyHabit = { id: "h2", title: "Water", type: "quantity", frequency: "daily", targetValue: 8, unit: "cups", completedDates: [], logs: {} };
  qtyHabit = setHabitValueForDate(qtyHabit, today, 5);
  assert.equal(getHabitProgressOnDate(qtyHabit, today).completed, false);
  assert.equal(getHabitProgressOnDate(qtyHabit, today).value, 5);

  qtyHabit = setHabitValueForDate(qtyHabit, today, 8);
  assert.equal(getHabitProgressOnDate(qtyHabit, today).completed, true);
  assert.ok(qtyHabit.completedDates.includes(today));

  qtyHabit = setHabitValueForDate(qtyHabit, today, 3);
  assert.equal(getHabitProgressOnDate(qtyHabit, today).completed, false);
  assert.equal(qtyHabit.completedDates.includes(today), false);

  // 3. Paused habit is not due
  assert.equal(isHabitDueOnDate({ ...habit, paused: true }, today), false);

  // 4. Success rate bounds
  const rate = calculateHabitSuccessRate(habit, 10, today);
  assert.equal(rate, 30);

  // 5. Heatmap length
  const hm = buildHeatmapData([habit], 28, today);
  assert.equal(hm.length, 28);
  assert.equal(hm[hm.length - 1].completed, 1);
}
