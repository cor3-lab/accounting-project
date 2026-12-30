// js/sync/googleSync.js
// Cola offline-first (pending -> synced) con transporte inyectable, bloqueo de concurrencia y trazabilidad

import { WORKSPACES, getDeviceId } from "../config.js";
import { getAllRecords, putRecord } from "../db/indexeddb.js";

let isSyncing = false;
const VALID_TARGETS = new Set(["drive", "sheets"]);

async function defaultTransport(payload) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("Sin conexión a internet para sincronizar.");
  }
  return {
    ok: true,
    mode: "dry-run",
    snapshot_id: `dry-${Date.now()}`,
    received: payload.counts
  };
}

export async function collectPendingChanges({ workspace = null } = {}) {
  const [accountsRaw, entriesRaw] = await Promise.all([
    getAllRecords("accounts"),
    getAllRecords("entries")
  ]);

  const accounts = Array.isArray(accountsRaw) ? accountsRaw : [];
  const entries = Array.isArray(entriesRaw) ? entriesRaw : [];

  const matchesWorkspace = (record) => !workspace || record.workspace === workspace;

  const pendingAccounts = accounts.filter(
    (a) => a && a.sync_status === "pending" && matchesWorkspace(a)
  );
  const pendingEntries = entries.filter(
    (e) => e && e.sync_status === "pending" && matchesWorkspace(e)
  );

  return {
    device_id: getDeviceId(),
    exported_at: new Date().toISOString(),
    workspace: workspace || "all",
    workspaces: WORKSPACES,
    accounts: pendingAccounts,
    entries: pendingEntries,
    counts: {
      accounts: pendingAccounts.length,
      entries: pendingEntries.length
    }
  };
}

export async function syncPendingToGoogle({
  transport = defaultTransport,
  target = "drive",
  workspace = null
} = {}) {
  const normalizedTarget = VALID_TARGETS.has(target) ? target : "drive";

  if (isSyncing) {
    return { synced: 0, target: normalizedTarget, skipped: true, reason: "sync_in_progress" };
  }

  isSyncing = true;
  try {
    const batch = await collectPendingChanges({ workspace });
    const totalPending = batch.counts.accounts + batch.counts.entries;

    if (totalPending === 0) {
      return { synced: 0, target: normalizedTarget, skipped: true, reason: "nothing_pending" };
    }

    const result = await transport({ ...batch, target: normalizedTarget });
    if (!result || result.ok !== true) {
      throw new Error("La sincronización remota no confirmó el lote.");
    }

    const nowIso = new Date().toISOString();

    for (const account of batch.accounts) {
      if (!account || !account.id) continue;
      await putRecord("accounts", {
        ...account,
        sync_status: "synced",
        synced_at: nowIso,
        sync_target: normalizedTarget
      });
    }

    for (const entry of batch.entries) {
      if (!entry || !entry.id) continue;
      await putRecord("entries", {
        ...entry,
        sync_status: "synced",
        synced_at: nowIso,
        sync_target: normalizedTarget
      });
    }

    await putRecord("meta", {
      key: "last_sync_at",
      value: nowIso,
      status: "ok",
      mode: result.mode || "remote",
      target: normalizedTarget,
      workspace: batch.workspace,
      snapshot_id: result.snapshot_id || null,
      synced_accounts: batch.counts.accounts,
      synced_entries: batch.counts.entries,
      last_error: null
    });

    return {
      synced: totalPending,
      target: normalizedTarget,
      mode: result.mode || "remote",
      synced_at: nowIso,
      snapshot_id: result.snapshot_id || null
    };
  } catch (err) {
    const errorIso = new Date().toISOString();
    try {
      await putRecord("meta", {
        key: "last_sync_error",
        value: errorIso,
        target: normalizedTarget,
        workspace: workspace || "all",
        message: err && err.message ? err.message : String(err)
      });
    } catch {
      // Evita ocultar el error original si IndexedDB falla al guardar meta
    }
    throw err;
  } finally {
    isSyncing = false;
  }
}
