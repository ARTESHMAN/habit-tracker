import {
  STORAGE_KEY,
  LEGACY_STORAGE_KEY_V2,
  PRE_MIGRATION_BACKUP_KEY,
  AUTO_BACKUP_KEY
} from "./constants.js";
import { createDefaultState } from "./schema.js";
import { migrateState } from "./migrations.js";

/**
 * Safe persistence layer (works in browser localStorage and supports injected storage for tests).
 */
export function createStorage(adapter = null) {
  const store = adapter || (typeof localStorage !== "undefined" ? localStorage : createMemoryStorage());

  function readJSON(key) {
    try {
      const raw = store.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      console.warn(`[Storage] Failed to parse "${key}":`, err);
      return null;
    }
  }

  function writeJSON(key, value) {
    try {
      const serialized = JSON.stringify(value);
      store.setItem(key, serialized);
      return { ok: true, bytes: serialized.length };
    } catch (err) {
      const isQuota = err && (err.name === "QuotaExceededError" || err.code === 22);
      console.error(`[Storage] Failed to write "${key}":`, err);
      return { ok: false, error: isQuota ? "Storage quota exceeded. Please export a backup and free space." : err.message };
    }
  }

  function load() {
    const v3Raw = readJSON(STORAGE_KEY);
    if (v3Raw) {
      const result = migrateState(v3Raw);
      if (result.migrated) {
        writeJSON(PRE_MIGRATION_BACKUP_KEY, v3Raw);
        writeJSON(STORAGE_KEY, result.state);
      }
      return result;
    }

    // Check legacy v2 key
    const v2Raw = readJSON(LEGACY_STORAGE_KEY_V2);
    if (v2Raw) {
      // Save untouched pre-migration snapshot first so data is never lost
      writeJSON(PRE_MIGRATION_BACKUP_KEY, v2Raw);
      const result = migrateState(v2Raw);
      writeJSON(STORAGE_KEY, result.state);
      return result;
    }

    return { state: createDefaultState(), migrated: false, fromVersion: null };
  }

  function save(state) {
    const payload = {
      ...state,
      meta: {
        ...(state.meta || {}),
        updatedAt: new Date().toISOString()
      }
    };
    return writeJSON(STORAGE_KEY, payload);
  }

  function saveAutoBackup(state) {
    return writeJSON(AUTO_BACKUP_KEY, {
      savedAt: new Date().toISOString(),
      state
    });
  }

  function getAutoBackup() {
    return readJSON(AUTO_BACKUP_KEY);
  }

  function getPreMigrationBackup() {
    return readJSON(PRE_MIGRATION_BACKUP_KEY);
  }

  function estimateUsageBytes() {
    let total = 0;
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (raw) total += raw.length * 2;
    } catch {
      return 0;
    }
    return total;
  }

  return {
    load,
    save,
    saveAutoBackup,
    getAutoBackup,
    getPreMigrationBackup,
    estimateUsageBytes,
    readJSON,
    writeJSON
  };
}

export function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); }
  };
}
