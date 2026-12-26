import { safeParseURL } from "../utils/format.js";
import { validateImportedData } from "../core/schema.js";
import { migrateState } from "../core/migrations.js";

/**
 * Optional Firebase Realtime Database Sync Service.
 * IMPORTANT SECURITY NOTE:
 * A Sync Key in a database path is NOT real authentication. Users connecting
 * Firebase MUST configure Firebase Authentication and Database Security Rules.
 */

function endpointFor(baseUrl, syncKey) {
  const safeUrl = safeParseURL(baseUrl);
  if (!safeUrl) throw new Error("Invalid Firebase URL. Must start with https://");
  const cleanKey = String(syncKey || "").trim();
  if (!cleanKey || cleanKey.length < 6) {
    throw new Error("Sync path key must be at least 6 characters.");
  }
  return `${safeUrl}/momentumOS/${encodeURIComponent(cleanKey)}.json`;
}

export async function pushStateToFirebase(state, firebaseUrl, syncKey) {
  const endpoint = endpointFor(firebaseUrl, syncKey);
  const payload = {
    ...state,
    // Never push credentials/url back inside data payload
    syncConfig: undefined,
    meta: {
      ...(state.meta || {}),
      updatedAt: new Date().toISOString()
    }
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(endpoint, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`Cloud save failed (HTTP ${res.status}). Check Firebase rules.`);
    }
    return { ok: true, syncedAt: payload.meta.updatedAt };
  } finally {
    clearTimeout(timeout);
  }
}

export async function pullStateFromFirebase(firebaseUrl, syncKey) {
  const endpoint = endpointFor(firebaseUrl, syncKey);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Cloud fetch failed (HTTP ${res.status}). Check Firebase rules.`);
    }
    const data = await res.json();
    if (!data) {
      return { ok: true, empty: true, state: null };
    }
    const validation = validateImportedData(data);
    if (!validation.valid) {
      throw new Error("Cloud data failed validation: " + validation.issues.join(" "));
    }
    const migrated = migrateState(data);
    return {
      ok: true,
      empty: false,
      state: migrated.state,
      remoteUpdatedAt: data.meta?.updatedAt || null,
      format: validation.format
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Simple timestamp-based conflict detection between local and remote snapshots.
 */
export function detectSyncConflict(localState, remoteState) {
  const localTime = Date.parse(localState?.meta?.updatedAt || "") || 0;
  const remoteTime = Date.parse(remoteState?.meta?.updatedAt || "") || 0;
  if (!remoteTime) return "local_newer";
  if (!localTime) return "remote_newer";
  if (Math.abs(localTime - remoteTime) < 2000) return "in_sync";
  return remoteTime > localTime ? "remote_newer" : "conflict_local_newer";
}
