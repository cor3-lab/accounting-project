// js/ui/chartView.js
// Vista del Plan de Cuentas: búsqueda, explicación, activar/desactivar y alta de cuentas

import { ACCOUNT_NATURES, ACCOUNT_TYPES } from "../config.js";
import { getByIndex } from "../db/indexeddb.js";
import {
  createAccount,
  setAccountActive,
  sortAndFilterAccounts,
  suggestChildCode,
  suggestNatureByType
} from "../domain/accounts.js";
import { getCatalogForWorkspace } from "../domain/universalChart.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderChartView({ container, workspace, onAccountsChanged }) {
  let accounts = [];
  let query = "";
  let onlyActive = false;
  let renderToken = 0;

  const safeWorkspace = escapeHtml(workspace);

  container.innerHTML = `
    <section class="chart-view">
      <header class="chart-header">
        <div>
          <h2>Plan de cuentas (${safeWorkspace})</h2>
          <p class="muted">Consulta criterios contables o agrega nuevas cuentas sin duplicar códigos.</p>
        </div>
        <button type="button" id="btnToggleNewAccount">+ Nueva cuenta</button>
      </header>

      <div class="chart-toolbar">
        <input type="search" id="chartSearch" placeholder="Buscar por código, nombre o explicación..." />
        <label>
          <input type="checkbox" id="chartOnlyActive" />
          Solo activas
        </label>
      </div>

      <form id="newAccountForm" class="card hidden" novalidate>
        <h3>Añadir cuenta a ${safeWorkspace}</h3>
        <div class="grid-2">
          <label>
            Cuenta padre (opcional)
            <select id="accParent"></select>
          </label>
          <label>
            Código
            <input type="text" id="accCodigo" placeholder="Ej. 1.1.05" required />
          </label>
          <label>
            Nombre
            <input type="text" id="accNombre" placeholder="Ej. Caja chica sucursal" required />
          </label>
          <label>
            Tipo
            <select id="accTipo">
              ${ACCOUNT_TYPES.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("")}
            </select>
          </label>
          <label>
            Naturaleza
            <select id="accNaturaleza">
              ${ACCOUNT_NATURES.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("")}
            </select>
          </label>
          <label class="checkbox-inline">
            <input type="checkbox" id="accPermiteMov" checked />
            Permite movimientos directos
          </label>
        </div>
        <label>
          Explicación / criterio de uso
          <textarea id="accExplicacion" rows="2" placeholder="Cuándo usar esta cuenta y qué ejemplos incluye..." required></textarea>
        </label>
        <div id="accFormError" class="error-text" role="alert"></div>
        <div class="actions">
          <button type="submit" id="btnSaveAccount">Guardar cuenta</button>
          <button type="button" id="btnCancelAccount">Cancelar</button>
        </div>
      </form>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Código</th>
              <th>Cuenta</th>
              <th>Tipo</th>
              <th>Naturaleza</th>
              <th>Explicación</th>
              <th>Estado</th>
              <th>Sync</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody id="chartRows" aria-live="polite"></tbody>
        </table>
      </div>
    </section>
  `;

  const elForm = container.querySelector("#newAccountForm");
  const elError = container.querySelector("#accFormError");
  const elParent = container.querySelector("#accParent");
  const elCodigo = container.querySelector("#accCodigo");
  const elNombre = container.querySelector("#accNombre");
  const elExplicacion = container.querySelector("#accExplicacion");
  const elPermiteMov = container.querySelector("#accPermiteMov");
  const elBtnSave = container.querySelector("#btnSaveAccount");
  const elBtnCancel = container.querySelector("#btnCancelAccount");
  const elTipo = container.querySelector("#accTipo");
  const elNaturaleza = container.querySelector("#accNaturaleza");
  const elRows = container.querySelector("#chartRows");
  const elSearch = container.querySelector("#chartSearch");
  const elOnlyActive = container.querySelector("#chartOnlyActive");

  let codeWasSuggested = false;

  function isStillMounted() {
    return container.isConnected && container.querySelector("#chartRows") === elRows;
  }

  function fillParentSelect() {
    const sorted = sortAndFilterAccounts(accounts);
    elParent.innerHTML =
      `<option value="">— Sin cuenta padre —</option>` +
      sorted
        .map(
          (a) =>
            `<option value="${escapeHtml(a.id)}">${escapeHtml(a.codigo)} · ${escapeHtml(a.nombre)}</option>`
        )
        .join("");
  }

  function renderRows() {
    const filtered = sortAndFilterAccounts(accounts, { query, onlyActive });
    if (!filtered.length) {
      elRows.innerHTML = `<tr><td colspan="8">No hay cuentas que coincidan con el filtro.</td></tr>`;
      return;
    }

    elRows.innerHTML = filtered
      .map(
        (acc) => `
        <tr class="${acc.activa === false ? "is-inactive" : ""}">
          <td><code>${escapeHtml(acc.codigo)}</code></td>
          <td><strong>${escapeHtml(acc.nombre)}</strong></td>
          <td>${escapeHtml(acc.tipo)}</td>
          <td>${escapeHtml(acc.naturaleza)}</td>
          <td>${escapeHtml(acc.explicacion || "")}</td>
          <td>${acc.activa === false ? "Inactiva" : "Activa"}</td>
          <td>${escapeHtml(acc.sync_status || "pending")}</td>
          <td>
            <button type="button" data-toggle-id="${escapeHtml(acc.id)}" data-next-active="${acc.activa === false}">
              ${acc.activa === false ? "Activar" : "Desactivar"}
            </button>
          </td>
        </tr>
      `
      )
      .join("");
  }

  async function syncMissingFromUniversalCatalog(existingAccounts) {
    if (typeof getCatalogForWorkspace !== "function") return existingAccounts;

    const catalog = await getCatalogForWorkspace(workspace, { onlyActive: true });
    if (!Array.isArray(catalog) || !catalog.length) return existingAccounts;

    const existingCodes = new Set(existingAccounts.map((a) => String(a.codigo)));
    const missing = catalog.filter((item) => item.codigo && !existingCodes.has(String(item.codigo)));
    if (!missing.length) return existingAccounts;

    await Promise.all(
      missing.map((item) =>
        createAccount({
          workspace,
          parent_id: null,
          codigo: item.codigo,
          nombre: item.nombre || item.codigo,
          tipo: item.tipo || "ACTIVO",
          naturaleza: item.naturaleza || suggestNatureByType(item.tipo || "ACTIVO"),
          permite_movimientos: true,
          explicacion: item.explicacion || ""
        }).catch(() => null)
      )
    );

    return getByIndex("accounts", "workspace", workspace);
  }

  async function refresh() {
    const token = ++renderToken;
    try {
      const loaded = await getByIndex("accounts", "workspace", workspace);
      const resolved = loaded.length ? loaded : await syncMissingFromUniversalCatalog(loaded);
      if (token !== renderToken || !isStillMounted()) return;
      accounts = resolved;
      fillParentSelect();
      renderRows();
    } catch (err) {
      if (token !== renderToken || !isStillMounted()) return;
      elRows.innerHTML = `<tr><td colspan="8" class="error-text">${escapeHtml(
        err && err.message ? err.message : "No se pudieron cargar las cuentas."
      )}</td></tr>`;
    }
  }

  container.querySelector("#btnToggleNewAccount").addEventListener("click", () => {
    elForm.classList.toggle("hidden");
    elError.textContent = "";
    elNaturaleza.value = suggestNatureByType(elTipo.value);
  });

  elBtnCancel.addEventListener("click", () => {
    elForm.classList.add("hidden");
    elForm.reset();
    codeWasSuggested = false;
    elError.textContent = "";
  });

  elCodigo.addEventListener("input", () => {
    codeWasSuggested = false;
  });

  elTipo.addEventListener("change", () => {
    elNaturaleza.value = suggestNatureByType(elTipo.value);
  });

  elParent.addEventListener("change", () => {
    const parent = accounts.find((a) => a.id === elParent.value);
    if (parent) {
      const suggested = suggestChildCode(parent, accounts);
      if (suggested && (!elCodigo.value.trim() || codeWasSuggested)) {
        elCodigo.value = suggested;
        codeWasSuggested = true;
      }
      elTipo.value = parent.tipo;
      elNaturaleza.value = suggestNatureByType(parent.tipo);
    } else if (codeWasSuggested) {
      elCodigo.value = "";
      codeWasSuggested = false;
    }
  });

  elSearch.addEventListener("input", (e) => {
    query = e.target.value;
    renderRows();
  });

  elOnlyActive.addEventListener("change", (e) => {
    onlyActive = e.target.checked;
    renderRows();
  });

  elForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    elError.textContent = "";

    const parent = accounts.find((a) => a.id === elParent.value) || null;
    if (elBtnSave) elBtnSave.disabled = true;
    if (elBtnCancel) elBtnCancel.disabled = true;

    try {
      await createAccount({
        workspace,
        parent_id: parent ? parent.id : null,
        codigo: elCodigo.value,
        nombre: elNombre.value,
        tipo: elTipo.value,
        naturaleza: elNaturaleza.value,
        permite_movimientos: elPermiteMov.checked,
        explicacion: elExplicacion.value
      });

      elForm.reset();
      codeWasSuggested = false;
      elForm.classList.add("hidden");
      await refresh();
      if (typeof onAccountsChanged === "function") onAccountsChanged();
    } catch (err) {
      elError.textContent = err.message || "No se pudo guardar la cuenta.";
    } finally {
      if (elBtnSave) elBtnSave.disabled = false;
      if (elBtnCancel) elBtnCancel.disabled = false;
    }
  });

  elRows.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-toggle-id]");
    if (!btn) return;
    const id = btn.getAttribute("data-toggle-id");
    const nextActive = btn.getAttribute("data-next-active") === "true";
    btn.disabled = true;
    elError.textContent = "";

    try {
      await setAccountActive(id, nextActive);
      await refresh();
      if (typeof onAccountsChanged === "function") onAccountsChanged();
    } catch (err) {
      if (isStillMounted()) {
        elError.textContent = err && err.message ? err.message : "No se pudo actualizar el estado de la cuenta.";
      }
    } finally {
      if (btn.isConnected) btn.disabled = false;
    }
  });

  refresh();
}
