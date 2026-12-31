// js/ui/app.js
// Orquestador principal: catálogo por perfil, navegación de vistas y sincronización offline-first

import { buildUniversalSeedAccounts } from "../db/seed.js";
import {
  seedUniversalCatalog,
  getCatalogForWorkspace,
  setAccountActivation
} from "../domain/universalChart.js";
import { collectPendingChanges, syncPendingToGoogle } from "../sync/googleSync.js";
import { renderEntryView } from "./entryView.js";
import { renderJournalView } from "./journalView.js";
import { renderChartView } from "./chartView.js";
import { renderUniversalChart } from "./universalChartView.js";

const DEFAULT_ACTIVATIONS = {
  personal: ["1.1.01", "1.1.02", "1.1.03", "2.1.01", "3.1.01", "4.1.01", "4.1.02", "5.1.01", "5.1.02", "5.1.03", "5.1.04"],
  negocio: ["1.1.01", "1.1.02", "1.1.03", "1.1.04", "2.1.01", "2.1.02", "3.1.01", "3.1.02", "4.1.01", "5.1.01", "5.1.02", "5.1.03"]
};

const WORKSPACE_OPTIONS = ["personal", "negocio"];

let onlineSyncTimer = null;
let visibilitySyncTimer = null;
let isSyncing = false;
let activeView = "entry";
let activeWorkspace = "personal";
let appRoot = null;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeWorkspace(workspace) {
  const clean = String(workspace || "personal").trim().toLowerCase();
  return clean || "personal";
}

export async function bootstrapWorkspaceCatalog(workspace) {
  const wsKey = normalizeWorkspace(workspace);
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

export async function renderActiveView(viewName = activeView) {
  if (!appRoot) return;
  const container = appRoot.querySelector("#viewContainer");
  if (!container) return;

  activeView = viewName;

  appRoot.querySelectorAll("[data-view]").forEach((btn) => {
    const isCurrent = btn.dataset.view === activeView;
    btn.classList.toggle("is-active", isCurrent);
    btn.setAttribute("aria-selected", String(isCurrent));
  });

  const onDataMutated = async () => {
    await refreshPendingBadge();
  };

  if (activeView === "entry") {
    renderEntryView({
      container,
      workspace: activeWorkspace,
      onEntrySaved: onDataMutated
    });
    return;
  }

  if (activeView === "journal") {
    renderJournalView({
      container,
      workspace: activeWorkspace,
      onDataChanged: onDataMutated
    });
    return;
  }

  if (activeView === "chart") {
    renderChartView({
      container,
      workspace: activeWorkspace,
      onAccountsChanged: onDataMutated
    });
    return;
  }

  await renderUniversalChart(container, activeWorkspace, onDataMutated);
}

export async function runSync({
  target = "drive",
  currentView = activeView,
  renderJournal = () => renderActiveView("journal")
} = {}) {
  if (isSyncing) return null;
  isSyncing = true;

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
    isSyncing = false;
    if (btn) btn.disabled = false;
  }
}

function bindUpdateBanner(root) {
  if (window.__pwaUpdateBound) return;
  window.__pwaUpdateBound = true;

  window.addEventListener("pwa:update-available", (event) => {
    if (root.querySelector("#pwaUpdateBanner")) return;

    const waitingWorker = event.detail?.worker || event.detail?.reg?.waiting;
    const banner = document.createElement("div");
    banner.id = "pwaUpdateBanner";
    banner.className = "update-banner";
    banner.innerHTML = `
      <span>Hay una nueva versión disponible.</span>
      <button type="button" id="btnApplyUpdate">Actualizar ahora</button>
    `;

    root.prepend(banner);

    banner.querySelector("#btnApplyUpdate")?.addEventListener("click", () => {
      if (waitingWorker) {
        waitingWorker.postMessage({ type: "SKIP_WAITING" });
      } else {
        window.location.reload();
      }
    });
  });
}

function bindVisibilitySync({ getActiveView, renderJournal, target = "drive" }) {
  if (window.__syncVisibilityBound) return;
  window.__syncVisibilityBound = true;

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !navigator.onLine || isSyncing) {
      return;
    }
    clearTimeout(visibilitySyncTimer);
    visibilitySyncTimer = setTimeout(() => {
      runSync({
        target,
        currentView: getActiveView(),
        renderJournal
      });
    }, 600);
  });
}

export function bindSyncListeners({
  getActiveView = () => activeView,
  renderJournal = () => renderActiveView("journal"),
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

  bindVisibilitySync({ getActiveView, renderJournal, target });
}

export async function initApp(root) {
  if (!root) {
    throw new Error("No se encontró el contenedor #app.");
  }

  appRoot = root;
  activeWorkspace = normalizeWorkspace(localStorage.getItem("active_workspace") || "personal");
  const wsOptions = WORKSPACE_OPTIONS.includes(activeWorkspace)
    ? WORKSPACE_OPTIONS
    : [activeWorkspace, ...WORKSPACE_OPTIONS];

  root.innerHTML = `
    <header class="topbar">
      <div class="topbar-brand">
        <strong>Proyecto de Contabilidad</strong>
        <span id="syncStatus" class="sync-status">Listo (offline-first)</span>
      </div>
      <div class="topbar-actions">
        <label class="sr-only" for="workspaceSelect">Perfil</label>
        <select id="workspaceSelect">
          ${wsOptions
            .map(
              (ws) => `<option value="${escapeHtml(ws)}" ${ws === activeWorkspace ? "selected" : ""}>${escapeHtml(ws)}</option>`
            )
            .join("")}
        </select>
        <span class="badge">Pendientes: <strong id="pendingCount" data-pending="0">0</strong></span>
        <button id="btnSyncNow" type="button">Sincronizar</button>
      </div>
    </header>
    <nav class="tabs" role="tablist" aria-label="Secciones de contabilidad">
      <button type="button" role="tab" data-view="entry" aria-selected="true">Asiento</button>
      <button type="button" role="tab" data-view="journal" aria-selected="false">Diario</button>
      <button type="button" role="tab" data-view="chart" aria-selected="false">Plan de cuentas</button>
      <button type="button" role="tab" data-view="universal" aria-selected="false">Catálogo universal</button>
    </nav>
    <main id="viewContainer" class="view-container">
      <p>Cargando vista...</p>
    </main>
  `;

  bindUpdateBanner(root);
  await bootstrapWorkspaceCatalog(activeWorkspace);

  root.querySelectorAll("[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      renderActiveView(btn.dataset.view);
    });
  });

  const wsSelect = root.querySelector("#workspaceSelect");
  if (wsSelect) {
    wsSelect.addEventListener("change", async (e) => {
      activeWorkspace = normalizeWorkspace(e.target.value);
      localStorage.setItem("active_workspace", activeWorkspace);
      await bootstrapWorkspaceCatalog(activeWorkspace);
      await renderActiveView(activeView);
      await refreshPendingBadge();
    });
  }

  bindSyncListeners({
    getActiveView: () => activeView,
    renderJournal: () => renderActiveView("journal"),
    target: "drive"
  });

  await renderActiveView("entry");
  await refreshPendingBadge();
}
