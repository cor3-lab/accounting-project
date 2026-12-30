// js/ui/app.js
// Arranque del catálogo por perfil y cableado de sincronización offline-first

import { buildUniversalSeedAccounts } from "../db/seed.js";
import {
  seedUniversalCatalog,
  getCatalogForWorkspace,
  setAccountActivation
} from "../domain/universalChart.js";
import { collectPendingChanges, syncPendingToGoogle } from "../sync/googleSync.js";

const DEFAULT_ACTIVATIONS = {
  personal: ["1.1.01", "1.1.02", "1.1.03", "2.1.01", "3.1.01", "4.1.01", "4.1.02", "5.1.01", "5.1.02", "5.1.03", "5.1.04"],
  negocio: ["1.1.01", "1.1.02", "1.1.03", "1.1.04", "2.1.01", "2.1.02", "3.1.01", "3.1.02", "4.1.01", "5.1.01", "5.1.02", "5.1.03"]
};

let onlineSyncTimer = null;

export async function bootstrapWorkspaceCatalog(workspace) {
  const wsKey = String(workspace || "personal").toLowerCase();
  await seedUniversalCatalog(buildUniversalSeedAccounts());

  const current = await getCatalogForWorkspace(wsKey);
  const hasAnyActive = current.some((r) => r.active);

  if (!hasAnyActive) {
    const catalogCodes = new Set(current.map((r) => r.codigo));
    const defaults =
      DEFAULT_ACTIVATIONS[wsKey] || current.slice(0, 6).map((r) => r.codigo);
    const toActivate = defaults.filter((code) => catalogCodes.has(code));

    await Promise.all(
      toActivate.map((code) => setAccountActivation(wsKey, code, true))
    );
  }

  return getCatalogForWorkspace(wsKey, { onlyActive: true });
}

export async function refreshPendingBadge() {
  const badge = document.querySelector("#pendingCount");
  const batch = await collectPendingChanges();
  const total = batch.counts.accounts + batch.counts.entries;

  if (badge) {
    badge.textContent = String(total);
    badge.dataset.pending = String(total);
  }

  return total;
}

export async function runSync({
  target = "drive",
  activeView = null,
  renderJournal = null
} = {}) {
  const btn = document.querySelector("#btnSyncNow");
  const statusEl = document.querySelector("#syncStatus");

  if (btn) btn.disabled = true;
  if (statusEl) statusEl.textContent = "Sincronizando...";

  try {
    const res = await syncPendingToGoogle({ target });
    await refreshPendingBadge();

    if (res.skipped && res.reason === "nothing_pending") {
      if (statusEl) statusEl.textContent = "Todo sincronizado";
    } else {
      if (statusEl) {
        statusEl.textContent = `Sincronizado (${res.synced}) · ${new Date(res.synced_at).toLocaleTimeString()}`;
      }
      if (activeView === "journal" && typeof renderJournal === "function") {
        await renderJournal();
      }
    }

    return res;
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = `Pendiente: ${err && err.message ? err.message : "error de red"}`;
    }
    return null;
  } finally {
    if (btn) btn.disabled = false;
  }
}

export function bindSyncListeners({
  getActiveView,
  renderJournal,
  target = "drive"
} = {}) {
  const btn = document.querySelector("#btnSyncNow");
  if (btn) {
    btn.addEventListener("click", () => {
      runSync({ target, activeView: getActiveView?.(), renderJournal });
    });
  }

  window.addEventListener("online", () => {
    clearTimeout(onlineSyncTimer);
    onlineSyncTimer = setTimeout(() => {
      runSync({ target, activeView: getActiveView?.(), renderJournal });
    }, 800);
  });
}
