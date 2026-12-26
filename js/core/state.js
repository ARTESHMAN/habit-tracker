import { createStorage } from "./storage.js";
import { normalizeState, createDefaultState } from "./schema.js";
import { bus } from "./events.js";
import { debounce } from "../utils/format.js";

/**
 * Centralized reactive Store with persistence, auto-backup, and undo snapshot support.
 */
class StateStore {
  constructor() {
    this.storage = createStorage();
    this.state = createDefaultState();
    this.undoStack = [];
    this.maxUndo = 15;
    this.migrationInfo = null;
    this.lastSaveError = null;
    this.debouncedBackup = debounce(() => {
      this.storage.saveAutoBackup(this.state);
    }, 5000);
  }

  init() {
    const result = this.storage.load();
    this.state = result.state;
    this.migrationInfo = result.migrated ? { from: result.fromVersion } : null;
    return this.state;
  }

  get() {
    return this.state;
  }

  update(mutator, { silent = false, recordUndo = false, label = "" } = {}) {
    if (recordUndo) {
      this.undoStack.push({
        label,
        snapshot: JSON.stringify(this.state)
      });
      if (this.undoStack.length > this.maxUndo) {
        this.undoStack.shift();
      }
    }

    mutator(this.state);
    this.state.meta.updatedAt = new Date().toISOString();

    const res = this.storage.save(this.state);
    if (!res.ok) {
      this.lastSaveError = res.error;
      bus.emit("storage:error", res.error);
    } else {
      this.lastSaveError = null;
      this.debouncedBackup();
    }

    if (!silent) {
      bus.emit("state:changed", { state: this.state, label });
    }
    return this.state;
  }

  replaceAll(newState, { preserveSync = false } = {}) {
    const currentSync = this.state.syncConfig;
    this.undoStack.push({
      label: "Before import",
      snapshot: JSON.stringify(this.state)
    });
    const normalized = normalizeState(newState);
    if (preserveSync && currentSync) {
      normalized.syncConfig = currentSync;
    }
    this.state = normalized;
    const res = this.storage.save(this.state);
    if (!res.ok) {
      this.lastSaveError = res.error;
      bus.emit("storage:error", res.error);
    }
    bus.emit("state:changed", { state: this.state, label: "replace" });
    return this.state;
  }

  undo() {
    const entry = this.undoStack.pop();
    if (!entry) return false;
    try {
      this.state = normalizeState(JSON.parse(entry.snapshot));
      this.storage.save(this.state);
      bus.emit("state:changed", { state: this.state, label: "undo" });
      return entry.label || true;
    } catch {
      return false;
    }
  }

  canUndo() {
    return this.undoStack.length > 0;
  }
}

export const store = new StateStore();
