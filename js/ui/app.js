// js/ui/app.js
// Orquestador principal: arranque offline-first, espacios, navegación y refresco de vistas

import { WORKSPACES, getDeviceId } from "../config.js";
import { getAllRecords, seedAccountsIfEmpty } from "../db/indexeddb.js";
import { renderChartView } from "./chartView.js";
import { renderEntryView } from "./entryView.js";
import { renderJournalView } from "./journalView.js";

export async function initApp(rootElement) {
  let workspace = localStorage.getItem("cuentamvp_workspace") || "negocio";
  if (!WORKSPACES.includes(workspace)) workspace = "negocio";

  let activeTab = "chart"; // "chart" | "entry" | "journal"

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
          <button type="button" id="btnSyncNow" disabled title="Pendiente conectar GoogleSync">Sync</button>
        </div>
      </header>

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
  const elDevice = rootElement.querySelector("#deviceBadge");
  const elView = rootElement.querySelector("#viewContainer");
  const tabButtons = [...rootElement.querySelectorAll("nav.tabs button")];

  elWs.value = workspace;
  elDevice.textContent = `Equipo: ${getDeviceId().slice(0, 8)}`;

  async function updateStatusBadges() {
    const online = navigator.onLine;
    elNet.textContent = online ? "Online" : "Offline";
    elNet.className = `badge ${online ? "ok" : "warn"}`;

    const [accounts, entries] = await Promise.all([
      getAllRecords("accounts"),
      getAllRecords("entries")
    ]);
    const pending = [...accounts, ...entries].filter((r) => r.sync_status === "pending").length;
    elPending.textContent = `Pendientes: ${pending}`;
    elPending.className = `badge ${pending ? "warn" : "ok"}`;
  }

  function renderActiveTab() {
    tabButtons.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === activeTab);
    });

    if (activeTab === "chart") {
      renderChartView({
        container: elView,
        workspace,
        onAccountsChanged: updateStatusBadges
      });
    } else if (activeTab === "entry") {
      renderEntryView({
        container: elView,
        workspace,
        onEntrySaved: async () => {
          await updateStatusBadges();
          activeTab = "journal";
          renderActiveTab();
        }
      });
    } else {
      renderJournalView({
        container: elView,
        workspace,
        onDataChanged: updateStatusBadges
      });
    }
  }

  elWs.addEventListener("change", async () => {
    workspace = elWs.value;
    localStorage.setItem("cuentamvp_workspace", workspace);
    await updateStatusBadges();
    renderActiveTab();
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.dataset.tab;
      renderActiveTab();
    });
  });

  window.addEventListener("online", updateStatusBadges);
  window.addEventListener("offline", updateStatusBadges);

  // 1. Sembrar catálogo base solo si accounts está vacío
  await seedAccountsIfEmpty();
  // 2. Estado inicial de red y cola pendiente
  await updateStatusBadges();
  // 3. Renderizar vista activa
  renderActiveTab();
}
