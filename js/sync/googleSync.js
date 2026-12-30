// js/sync/googleSync.js
// Cola offline-first (pending -> synced) con transporte inyectable y bloqueo de concurrencia

import { WORKSPACES, getDeviceId } from "../config.js";
import { getAllRecords, putRecord } from "../db/indexeddb.js";

let isSyncing = false;

async function defaultTransport(payload) {
  if (!navigator.onLine) {
    throw new Error("Sin conexión a internet para sincronizar.");
  }
  return { ok: true, mode: "dry-run", received: payload.counts };
}

export async function collectPendingChanges() {
  const [accounts, entries] = await Promise.all([
    getAllRecords("accounts"),
    getAllRecords("entries")
  ]);

  const pendingAccounts = accounts.filter((a) => a.sync_status === "pending");
  const pendingEntries = entries.filter((e) => e.sync_status === "pending");

  return {
    device_id: getDeviceId(),
    exported_at: new Date().toISOString(),
    workspaces: WORKSPACES,
    accounts: pendingAccounts,
    entries: pendingEntries,
    counts: {
      accounts: pendingAccounts.length,
      entries: pendingEntries.length
    }
  };
}

export async function syncPendingToGoogle({ transport = defaultTransport, target = "drive" } = {}) {
  if (isSyncing) {
    return { synced: 0, target, skipped: true, reason: "sync_in_progress" };
  }

  isSyncing = true;
  try {
    const batch = await collectPendingChanges();
    const totalPending = batch.counts.accounts + batch.counts.entries;

    if (totalPending === 0) {
      return { synced: 0, target, skipped: true, reason: "nothing_pending" };
    }

    const result = await transport({ ...batch, target });
    if (!result || result.ok !== true) {
      throw new Error("La sincronización remota no confirmó el lote.");
    }

    const nowIso = new Date().toISOString();

    for (const account of batch.accounts) {
      await putRecord("accounts", {
        ...account,
        sync_status: "synced",
        synced_at: nowIso
      });
    }

    for (const entry of batch.entries) {
      await putRecord("entries", {
        ...entry,
        sync_status: "synced",
        synced_at: nowIso
      });
    }

    await putRecord("meta", {
      key: "last_sync_at",
      value: nowIso,
      target,
      snapshot_id: result.snapshot_id || null,
      synced_accounts: batch.counts.accounts,
      synced_entries: batch.counts.entries
    });

    return {
      synced: totalPending,
      target,
      synced_at: nowIso,
      snapshot_id: result.snapshot_id || null
    };
  } finally {
    isSyncing = false;
  }
}
