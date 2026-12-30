// js/ui/app.js
// Arranque del catálogo por perfil, UI base y cableado de sincronización offline-first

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
let activeView = "catalog";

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
  currentView = activeView,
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
      if (currentView === "journal" && typeof renderJournal === "function") {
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
  getActiveView = () => activeView,
  renderJournal = null,
  target = "drive"
} = {}) {
  const btn = document.querySelector("#btnSyncNow");
  if (btn && !btn.dataset.bound) {
    btn.dataset.bound = "1";
    btn.addEventListener("click", () => {
      runSync({ target, currentView: getActiveView(), renderJournal });
    });
  }

  if (!window.__syncOnlineBound) {
    window.__syncOnlineBound = true;
    window.addEventListener("online", () => {
      clearTimeout(onlineSyncTimer);
      onlineSyncTimer = setTimeout(() => {
        runSync({ target, currentView: getActiveView(), renderJournal });
      }, 800);
    });
  }
}

export async function initApp(root) {
  if (!root) {
    throw new Error("No se encontró el contenedor #app.");
  }

  root.innerHTML = `
    <header class="topbar">
      <div class="topbar-brand">
        <strong>Proyecto de Contabilidad</strong>
        <span id="syncStatus" class="sync-status">Listo (offline-first)</span>
      </div>
      <div class="topbar-actions">
        <span class="badge">Pendientes: <strong id="pendingCount" data-pending="0">0</strong></span>
        <button id="btnSyncNow" type="button">Sincronizar</button>
      </div>
    </header>
    <main id="viewContainer" class="view-container">
      <p>Cargando catálogo...</p>
    </main>
  `;

  const workspace = localStorage.getItem("active_workspace") || "personal";
  const accounts = await bootstrapWorkspaceCatalog(workspace);

  const viewContainer = root.querySelector("#viewContainer");
  if (viewContainer) {
    const items = accounts
      .map((acc) => `<li><strong>${acc.codigo}</strong> — ${acc.nombre}</li>`)
      .join("");
    viewContainer.innerHTML = `
      <section>
        <h2>Perfil activo: ${workspace}</h2>
        <p>Cuentas activas: ${accounts.length}</p>
        <ul>${items}</ul>
      </section>
    `;
  }

  bindSyncListeners({
    getActiveView: () => activeView,
    target: "drive"
  });

  await refreshPendingBadge();
}
