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
  personal: [
    "1.1.01", "1.1.02", "1.1.03", "2.1.01", "3.1.01",
    "4.1.01", "4.1.02", "5.1.01", "5.1.02", "5.1.03", "5.1.04"
  ],
  negocio: [
    "1.1.01", "1.1.02", "1.1.03", "1.1.04", "2.1.01", "2.1.02",
    "3.1.01", "3.1.02", "4.1.01", "5.1.01", "5.1.02", "5.1.03"
  ]
};

const WORKSPACE_OPTIONS = ["personal", "negocio"];
const VALID_VIEWS = new Set(["entry", "journal", "chart", "universal"]);

const SYNC_ICON_SVG = `
  <svg class="sync-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M21 12a9 9 0 0 1-15.5 6.36L3 16"></path>
    <path d="M3 12a9 9 0 0 1 15.5-6.36L21 8"></path>
    <polyline points="3 21 3 16 8 16"></polyline>
    <polyline points="21 3 21 8 16 8"></polyline>
  </svg>
`;

let onlineSyncTimer = null;
let visibilitySyncTimer = null;
let isSyncing = false;
let activeView = "entry";
let activeWorkspace = "personal";
let appRoot = null;
let renderToken = 0;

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

function setSyncStatusText(text) {
  const statusEl = document.querySelector("#syncStatus");
  if (!statusEl) return;
  const offlineSuffix = navigator.onLine ? "" : " · Sin conexión";
  statusEl.textContent = `${text}${offlineSuffix}`;
}

function setSyncButtonBusy(busy) {
  const btn = document.querySelector("#btnSyncNow");
  if (!btn) return;
  btn.disabled = busy;
  btn.classList.toggle("is-syncing", busy);
  btn.setAttribute("aria-busy", String(busy));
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

  const nextView = VALID_VIEWS.has(viewName) ? viewName : "entry";
  const currentToken = ++renderToken;
  activeView = nextView;

  appRoot.querySelectorAll("[data-view]").forEach((btn) => {
    const isCurrent = btn.dataset.view === activeView;
    btn.classList.toggle("is-active", isCurrent);
    btn.setAttribute("aria-selected", String(isCurrent));
  });

  const onDataMutated = async () => {
    await refreshPendingBadge();
  };

  try {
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
  } catch (err) {
    if (currentToken !== renderToken) return;
    const msg = escapeHtml(err && err.message ? err.message : "Error al cargar la vista.");
    container.innerHTML = `<div class="card error-text" role="alert">${msg}</div>`;
  }
}

export async function runSync({
  target = "drive",
  currentView = activeView,
  renderJournal = () => renderActiveView("journal")
} = {}) {
  if (isSyncing) return null;
  isSyncing = true;

  setSyncButtonBusy(true);
  setSyncStatusText("Sincronizando...");

  try {
    const res = await syncPendingToGoogle({ target });
    await refreshPendingBadge();

    if (res && res.skipped && res.reason === "nothing_pending") {
      setSyncStatusText("Todo Sincronizado");
    } else if (res) {
      const time = res.synced_at
        ? new Date(res.synced_at).toLocaleTimeString()
        : new Date().toLocaleTimeString();
      setSyncStatusText(`Sincronizado (${res.synced}) · ${time}`);
      if (currentView === "journal" && typeof renderJournal === "function") {
        await renderJournal();
      }
    }

    return res;
  } catch (err) {
    const reason = err && err.message ? err.message : "error de red";
    setSyncStatusText(`Pendiente: ${reason}`);
    return null;
  } finally {
    isSyncing = false;
    setSyncButtonBusy(false);
  }
}

function bindUpdateBanner(root) {
  if (window.__pwaUpdateBound) return;
  window.__pwaUpdateBound = true;

  window.addEventListener("pwa:update-available", (event) => {
    if (root.querySelector("#pwaUpdateBanner")) return;

    const detail = event.detail || {};
    const waitingWorker =
      detail.reg?.waiting || detail.worker || navigator.serviceWorker?.controller;

    const banner = document.createElement("div");
    banner.id = "pwaUpdateBanner";
    banner.className = "update-banner";
    banner.setAttribute("role", "status");
    banner.innerHTML = `
      <span>Hay una nueva versión disponible.</span>
      <div class="update-actions">
        <button type="button" id="btnApplyUpdate">Actualizar ahora</button>
        <button type="button" id="btnDismissUpdate" aria-label="Cerrar aviso">×</button>
      </div>
    `;

    root.prepend(banner);

    banner.querySelector("#btnDismissUpdate")?.addEventListener("click", () => {
      banner.remove();
    });

    banner.querySelector("#btnApplyUpdate")?.addEventListener("click", (ev) => {
      const applyBtn = ev.currentTarget;
      if (applyBtn) applyBtn.disabled = true;

      const targetWorker = detail.reg?.waiting || waitingWorker;
      if (targetWorker && targetWorker !== navigator.serviceWorker?.controller) {
        targetWorker.postMessage({ type: "SKIP_WAITING" });
      } else {
        window.location.reload();
      }
    });
  });
}

function scheduleSync({ getActiveView, renderJournal, target, delayMs }) {
  if (!navigator.onLine || isSyncing) return;
  setTimeout(() => {
    if (!navigator.onLine || isSyncing) return;
    runSync({
      target,
      currentView: getActiveView(),
      renderJournal
    });
  }, delayMs);
}

function bindVisibilitySync({ getActiveView, renderJournal, target = "drive" }) {
  if (window.__syncVisibilityBound) return;
  window.__syncVisibilityBound = true;

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    clearTimeout(visibilitySyncTimer);
    visibilitySyncTimer = setTimeout(() => {
      scheduleSync({ getActiveView, renderJournal, target, delayMs: 0 });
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
      setSyncStatusText("Conexión restaurada");
      clearTimeout(onlineSyncTimer);
      onlineSyncTimer = setTimeout(() => {
        scheduleSync({ getActiveView, renderJournal, target, delayMs: 0 });
      }, 800);
    });

    window.addEventListener("offline", () => {
      setSyncStatusText("Listo (offline-first)");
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
      <div class="topbar-brand-col">
        <div class="topbar-brand">
          <strong>Proyecto de Contabilidad</strong>
          <span id="syncStatus" class="sync-status">Listo (offline-first)</span>
        </div>
        <div class="topbar-profile">
          <label class="sr-only" for="workspaceSelect">Perfil</label>
          <select id="workspaceSelect">
            ${wsOptions
              .map(
                (ws) =>
                  `<option value="${escapeHtml(ws)}" ${ws === activeWorkspace ? "selected" : ""}>${escapeHtml(ws)}</option>`
              )
              .join("")}
          </select>
        </div>
      </div>
      <div class="topbar-sync-col">
        <button id="btnSyncNow" class="btn-sync" type="button">
          ${SYNC_ICON_SVG}
          <span>Sincronizar</span>
        </button>
        <span class="badge">Pendientes: <strong id="pendingCount" data-pending="0">0</strong></span>
      </div>
    </header>
    <nav class="tabs" role="tablist" aria-label="Secciones de contabilidad">
      <button type="button" role="tab" data-view="entry" aria-selected="true">Asiento</button>
      <button type="button" role="tab" data-view="journal" aria-selected="false">Diario</button>
      <button type="button" role="tab" data-view="chart" aria-selected="false">Plan de Cuentas</button>
      <button type="button" role="tab" data-view="universal" aria-selected="false">Catálogo Universal</button>
    </nav>
    <main id="viewContainer" class="view-container">
      <p>Cargando vista...</p>
    </main>
  `;

  setSyncStatusText("Listo (offline-first)");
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
      const previousWorkspace = activeWorkspace;
      const nextWorkspace = normalizeWorkspace(e.target.value);
      wsSelect.disabled = true;

      try {
        activeWorkspace = nextWorkspace;
        localStorage.setItem("active_workspace", activeWorkspace);
        await bootstrapWorkspaceCatalog(activeWorkspace);
        await renderActiveView(activeView);
        await refreshPendingBadge();
      } catch (err) {
        activeWorkspace = previousWorkspace;
        wsSelect.value = previousWorkspace;
        setSyncStatusText(`Error de perfil: ${err && err.message ? err.message : "fallo"}`);
      } finally {
        wsSelect.disabled = false;
      }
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
