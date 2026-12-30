// js/ui/app.js
// Orquestador principal: arranque offline-first, espacios, navegación y refresco de vistas

import { WORKSPACES, getDeviceId } from "../config.js";
import { getAllRecords, seedAccountsIfEmpty } from "../db/indexeddb.js";
import { syncPendingToGoogle } from "../sync/googleSync.js";
import { renderChartView } from "./chartView.js";
import { renderEntryView } from "./entryView.js";
import { renderJournalView } from "./journalView.js";

export async function initApp(rootElement) {
  let workspace = localStorage.getItem("cuentamvp_workspace") || "negocio";
  if (!WORKSPACES.includes(workspace)) workspace = "negocio";

  let activeTab = "chart"; // "chart" | "entry" | "journal"
  let isSyncing = false;
  let renderToken = 0;

  rootElement.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          <strong>Proyecto de Contabilidad</strong>
          <small class="muted" id="deviceBadge"></small>
        </div>

        <div class="topbar-controls">
          <label>
            Espacio:
            <select id="wsSelect">
              <option value="negocio">Negocio</option>
              <option value="personal">Personal</option>
            </select>
          </label>
          <span id="netBadge" class="badge"></span>
          <span id="pendingBadge" class="badge"></span>
          <button type="button" id="btnSyncNow">Sync</button>
        </div>
      </header>

      <div id="updateBanner" class="card hidden" role="status">
        <span>Hay una nueva versión de la app lista.</span>
        <button type="button" id="btnReloadApp">Recargar</button>
      </div>

      <nav class="tabs" role="tablist">
        <button type="button" data-tab="chart" class="active">Plan de cuentas</button>
        <button type="button" data-tab="entry">Nuevo asiento</button>
        <button type="button" data-tab="journal">Libro Diario y Balance</button>
      </nav>

      <main id="viewContainer"></main>
    </div>
  `;

  const elWs = rootElement.querySelector("#wsSelect");
  const elNet = rootElement.querySelector("#netBadge");
  const elPending = rootElement.querySelector("#pendingBadge");
  const elSync = rootElement.querySelector("#btnSyncNow");
  const elDevice = rootElement.querySelector("#deviceBadge");
  const elView = rootElement.querySelector("#viewContainer");
  const elBanner = rootElement.querySelector("#updateBanner");
  const elReload = rootElement.querySelector("#btnReloadApp");
  const tabButtons = [...rootElement.querySelectorAll("nav.tabs button")];

  elWs.value = workspace;
  elDevice.textContent = `Equipo: ${getDeviceId().slice(0, 8)}`;

  async function updateStatusBadges() {
    const online = navigator.onLine;
    elNet.textContent = online ? "Online" : "Offline";
    elNet.className = `badge ${online ? "ok" : "warn"}`;

    const [accounts, entries, meta] = await Promise.all([
      getAllRecords("accounts"),
      getAllRecords("entries"),
      getAllRecords("meta").catch(() => [])
    ]);

    const pending = [...accounts, ...entries].filter(
      (r) => r.sync_status === "pending"
    ).length;

    elPending.textContent = `Pendientes: ${pending}`;
    elPending.className = `badge ${pending ? "warn" : "ok"}`;

    const lastSync = meta.find((m) => m.key === "last_sync_at")?.value;
    elSync.disabled = isSyncing || !online;
    elSync.textContent = isSyncing ? "Sincronizando..." : "Sync";
    elSync.title = lastSync
      ? `Última sync: ${new Date(lastSync).toLocaleString()}`
      : "Sincronizar pendientes";
  }

  async function renderActiveTab() {
    const token = ++renderToken;

    tabButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === activeTab);
    });

    elView.innerHTML = "";

    const refreshAll = async () => {
      await updateStatusBadges();
      if (token !== renderToken) return;
      if (activeTab === "journal") {
        await renderJournalView({
          container: elView,
          workspace,
          onDataChanged: updateStatusBadges
        });
      }
    };

    if (activeTab === "chart") {
      await renderChartView({
        container: elView,
        workspace,
        onAccountsChanged: updateStatusBadges
      });
    } else if (activeTab === "entry") {
      await renderEntryView({
        container: elView,
        workspace,
        onEntrySaved: async () => {
          await updateStatusBadges();
          if (token !== renderToken) return;
          activeTab = "journal";
          await renderActiveTab();
        }
      });
    } else {
      await renderJournalView({
        container: elView,
        workspace,
        onDataChanged: refreshAll
      });
    }
  }

  async function runSync({ silent = false } = {}) {
    if (isSyncing) return;
    if (!navigator.onLine) {
      if (!silent) alert("Sin conexión: los cambios siguen guardados en local.");
      return;
    }

    isSyncing = true;
    await updateStatusBadges();

    try {
      const res = await syncPendingToGoogle();
      await updateStatusBadges();
      if (activeTab === "journal" && !res.skipped) {
        await renderActiveTab();
      }
      if (!silent && !res.skipped) {
        alert(`Sincronizados ${res.synced} registro(s).`);
      }
    } catch (err) {
      if (!silent) {
        alert(err?.message || "No se pudo completar la sincronización.");
      }
    } finally {
      isSyncing = false;
      await updateStatusBadges();
    }
  }

  elWs.addEventListener("change", async () => {
    workspace = elWs.value;
    localStorage.setItem("cuentamvp_workspace", workspace);
    await updateStatusBadges();
    await renderActiveTab();
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", async () => {
      activeTab = btn.dataset.tab;
      await renderActiveTab();
    });
  });

  elSync.addEventListener("click", () => runSync({ silent: false }));

  window.addEventListener("online", async () => {
    await updateStatusBadges();
    await runSync({ silent: true });
  });
  window.addEventListener("offline", updateStatusBadges);

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistration().then((reg) => {
      if (!reg) return;
      if (reg.waiting) elBanner.classList.remove("hidden");
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            elBanner.classList.remove("hidden");
          }
        });
      });
    });

    elReload.addEventListener("click", () => {
      window.location.reload();
    });
  }

  await seedAccountsIfEmpty();
  await updateStatusBadges();
  await renderActiveTab();
}
