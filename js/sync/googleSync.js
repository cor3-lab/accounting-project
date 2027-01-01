// js/sync/googleSync.js
// Cola offline-first (pending -> synced) con transporte inyectable, bloqueo de concurrencia y trazabilidad

import { NOTE_SCOPES, WORKSPACES, getDeviceId } from "../config.js";
import { getAllRecords, putRecord } from "../db/indexeddb.js";

let isSyncing = false;
const VALID_TARGETS = new Set(["drive", "sheets"]);

async function safeGetAllRecords(storeName) {
  try {
    const rows = await getAllRecords(storeName);
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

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

export async function collectPendingChanges({
  workspace = null,
  includeAuditNotes = false
} = {}) {
  const [accountsRaw, entriesRaw, notesRaw, linksRaw, historyRaw] =
    await Promise.all([
      safeGetAllRecords("accounts"),
      safeGetAllRecords("entries"),
      safeGetAllRecords("accounting_notes"),
      safeGetAllRecords("note_links"),
      safeGetAllRecords("note_history")
    ]);

  const matchesWorkspace = (record) =>
    !workspace || record.workspace === workspace;

  const pendingAccounts = accountsRaw.filter(
    (a) => a && a.sync_status === "pending" && matchesWorkspace(a)
  );
  const pendingEntries = entriesRaw.filter(
    (e) => e && e.sync_status === "pending" && matchesWorkspace(e)
  );

  const pendingNotes = notesRaw.filter((n) => {
    if (!n || n.sync_status !== "pending" || !matchesWorkspace(n)) return false;
    if (!includeAuditNotes && n.alcance === NOTE_SCOPES.INTERNAL_AUDIT) {
      return false;
    }
    return true;
  });

  const pendingNoteIds = new Set(pendingNotes.map((n) => n.id));
  const pendingNoteLinks = linksRaw.filter(
    (l) => l && pendingNoteIds.has(l.nota_id)
  );
  const pendingNoteHistory = historyRaw.filter(
    (h) => h && pendingNoteIds.has(h.nota_id)
  );

  return {
    device_id: getDeviceId(),
    exported_at: new Date().toISOString(),
    workspace: workspace || "all",
    workspaces: WORKSPACES,
    include_audit_notes: Boolean(includeAuditNotes),
    accounts: pendingAccounts,
    entries: pendingEntries,
    accounting_notes: pendingNotes,
    note_links: pendingNoteLinks,
    note_history: pendingNoteHistory,
    counts: {
      accounts: pendingAccounts.length,
      entries: pendingEntries.length,
      accounting_notes: pendingNotes.length,
      note_links: pendingNoteLinks.length,
      note_history: pendingNoteHistory.length
    }
  };
}

export async function syncPendingToGoogle({
  transport = defaultTransport,
  target = "drive",
  workspace = null,
  includeAuditNotes = false
} = {}) {
  const normalizedTarget = VALID_TARGETS.has(target) ? target : "drive";

  if (isSyncing) {
    return {
      synced: 0,
      target: normalizedTarget,
      skipped: true,
      reason: "sync_in_progress"
    };
  }

  isSyncing = true;
  try {
    const batch = await collectPendingChanges({ workspace, includeAuditNotes });
    const totalPending =
      batch.counts.accounts +
      batch.counts.entries +
      batch.counts.accounting_notes;

    if (totalPending === 0) {
      return {
        synced: 0,
        target: normalizedTarget,
        skipped: true,
        reason: "nothing_pending"
      };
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

    for (const note of batch.accounting_notes) {
      if (!note || !note.id) continue;
      await putRecord("accounting_notes", {
        ...note,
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
      synced_notes: batch.counts.accounting_notes,
      last_error: null
    });

    return {
      synced: totalPending,
      target: normalizedTarget,
      mode: result.mode || "remote",
      synced_at: nowIso,
      snapshot_id: result.snapshot_id || null,
      counts: batch.counts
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
