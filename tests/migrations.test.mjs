import assert from "node:assert/strict";
import { migrateState } from "../js/core/migrations.js";
import { validateImportedData, runIntegrityCheck, createDefaultState } from "../js/core/schema.js";
import { createStorage, createMemoryStorage } from "../js/core/storage.js";
import { LEGACY_STORAGE_KEY_V2, PRE_MIGRATION_BACKUP_KEY, STORAGE_KEY } from "../js/core/constants.js";

export function run() {
  // 1. Legacy v2 payload migrates cleanly with ZERO data loss
  const legacyPayload = {
    deadlines: [
      { id: "dl_1", title: "OS Lab Report", date: "2026-12-30", hours: 6, priority: 3 },
      { id: "dl_2", title: "Networks Quiz", date: "2026-12-28", hours: 3, priority: 2 }
    ],
    studyTasks: [
      { id: "st_1", deadlineId: "dl_1", stepIndex: 0, title: "OS Lab Report — Session 1", date: "2026-12-26", hours: 2, done: true },
      { id: "st_2", deadlineId: "dl_1", stepIndex: 1, title: "OS Lab Report — Session 2", date: "2026-12-27", hours: 2, done: false }
    ],
    dailyCapacity: { "2026-12-27": 4, "2026-12-29": 0 },
    habits: [{ id: "h_1", title: "Deep Work", completedDates: ["2026-12-24", "2026-12-25"] }],
    syncConfig: { firebaseUrl: "https://example.firebaseio.com", syncKey: "secret-key" }
  };

  const mem = createMemoryStorage();
  mem.setItem(LEGACY_STORAGE_KEY_V2, JSON.stringify(legacyPayload));
  const storage = createStorage(mem);
  const loaded = storage.load();

  assert.equal(loaded.migrated, true);
  assert.equal(loaded.fromVersion, "v2-legacy");
  assert.equal(loaded.state.tasks.length, 2);
  assert.equal(loaded.state.tasks[0].id, "dl_1");
  assert.equal(loaded.state.tasks[0].isDeadline, true);
  assert.equal(loaded.state.tasks[0].estimatedHours, 6);
  assert.equal(loaded.state.sessions.length, 2);
  assert.equal(loaded.state.sessions[0].done, true);
  assert.equal(loaded.state.dailyCapacity["2026-12-29"], 0);
  assert.equal(loaded.state.habits[0].completedDates.length, 2);
  assert.equal(loaded.state.syncConfig.firebaseUrl, "https://example.firebaseio.com");

  // Pre-migration snapshot must exist untouched!
  const preBackup = JSON.parse(mem.getItem(PRE_MIGRATION_BACKUP_KEY));
  assert.equal(preBackup.deadlines.length, 2);
  assert.ok(mem.getItem(STORAGE_KEY));

  // 2. Subsequent load does NOT re-migrate
  const second = storage.load();
  assert.equal(second.migrated, false);

  // 3. Invalid imports rejected cleanly
  assert.equal(validateImportedData(null).valid, false);
  assert.equal(validateImportedData([]).valid, false);
  assert.equal(validateImportedData({ random: 123 }).valid, false);
  assert.equal(validateImportedData(legacyPayload).valid, true);
  assert.equal(validateImportedData(createDefaultState()).valid, true);

  // 4. Integrity check catches orphaned sessions
  const badState = createDefaultState();
  badState.sessions.push({ id: "s_orphan", taskId: "missing_task", title: "Orphan", date: "2026-12-26", hours: 1 });
  const integrity = runIntegrityCheck(badState);
  assert.equal(integrity.ok, false);
  assert.ok(integrity.warnings.length >= 1);

  // 5. Corrupt JSON handled gracefully without crashing
  const memBad = createMemoryStorage();
  memBad.setItem(STORAGE_KEY, "{broken json");
  const safe = createStorage(memBad).load();
  assert.equal(safe.state.schemaVersion, 3);
  assert.deepEqual(safe.state.tasks, []);

  // 6. migrateState with null
  assert.equal(migrateState(null).migrated, false);
}
