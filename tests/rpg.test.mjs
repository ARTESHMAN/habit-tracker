import assert from "node:assert/strict";
import { createDefaultState } from "../js/core/schema.js";
import { awardXP, getLevelInfo, applyBossDamage, evaluateAchievements } from "../js/engine/rpg.js";

export function run() {
  const state = createDefaultState();
  state.skills.push({ id: "sk_algo", name: "Algorithms", xp: 0, targetLevel: 10 });

  // 1. Idempotent XP awards (anti-abuse: same key cannot farm XP twice!)
  const first = awardXP(state, { key: "task:t1:done", amount: 50, reason: "Test task", date: "2026-12-26", skillId: "sk_algo" });
  const duplicate = awardXP(state, { key: "task:t1:done", amount: 50, reason: "Test task again", date: "2026-12-26", skillId: "sk_algo" });

  assert.equal(first.awarded, true);
  assert.equal(duplicate.awarded, false);
  assert.equal(state.rpg.xp, 50);
  assert.equal(state.skills[0].xp, 50);

  // 2. Daily XP cap prevents runaway farming
  state.settings.xpConfig.dailyXpCap = 100;
  const second = awardXP(state, { key: "task:t2:done", amount: 80, reason: "Big task", date: "2026-12-26" });
  assert.equal(second.awarded, true);
  assert.equal(second.amount, 50); // capped to 100 - 50
  const third = awardXP(state, { key: "task:t3:done", amount: 40, reason: "Over cap", date: "2026-12-26" });
  assert.equal(third.awarded, false);

  // 3. Level curve math
  assert.equal(getLevelInfo(0).level, 1);
  assert.ok(getLevelInfo(150).level >= 2);
  assert.ok(getLevelInfo(1500).level >= 5);

  // 4. Boss fight defeat rewards XP once
  state.settings.xpConfig.dailyXpCap = 1200;
  state.rpg.bosses.push({ id: "b1", title: "Finals", maxHp: 40, currentHp: 40, rewardXp: 200, status: "active" });
  assert.equal(applyBossDamage(state, "b1", 20).defeated, false);
  const kill = applyBossDamage(state, "b1", 25);
  assert.equal(kill.defeated, true);
  assert.equal(kill.xp.awarded, true);
  assert.equal(applyBossDamage(state, "b1", 20).defeated, false);

  // 5. Achievements unlock idempotently
  const unlocked1 = evaluateAchievements(state, 7);
  assert.ok(unlocked1.some((a) => a.id === "boss_slayer"));
  assert.ok(unlocked1.some((a) => a.id === "habit_streak_7"));
  const unlocked2 = evaluateAchievements(state, 7);
  assert.equal(unlocked2.length, 0);
}
