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

export function renderChartView({ container, workspace, onAccountsChanged }) {
  let accounts = [];
  let query = "";
  let onlyActive = false;

  container.innerHTML = `
    <section class="chart-view">
      <header class="chart-header">
        <div>
          <h2>Plan de cuentas (${workspace})</h2>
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
        <h3>Añadir cuenta a ${workspace}</h3>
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
              ${ACCOUNT_TYPES.map((t) => `<option value="${t}">${t}</option>`).join("")}
            </select>
          </label>
          <label>
            Naturaleza
            <select id="accNaturaleza">
              ${ACCOUNT_NATURES.map((n) => `<option value="${n}">${n}</option>`).join("")}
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
          <button type="submit">Guardar cuenta</button>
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
          <tbody id="chartRows"></tbody>
        </table>
      </div>
    </section>
  `;

  const elForm = container.querySelector("#newAccountForm");
  const elError = container.querySelector("#accFormError");
  const elParent = container.querySelector("#accParent");
  const elCodigo = container.querySelector("#accCodigo");
  const elTipo = container.querySelector("#accTipo");
  const elNaturaleza = container.querySelector("#accNaturaleza");
  const elRows = container.querySelector("#chartRows");
  const elSearch = container.querySelector("#chartSearch");
  const elOnlyActive = container.querySelector("#chartOnlyActive");

  function fillParentSelect() {
    const sorted = sortAndFilterAccounts(accounts);
    elParent.innerHTML =
      `<option value="">— Sin cuenta padre —</option>` +
      sorted
        .map((a) => `<option value="${a.id}">${a.codigo} · ${a.nombre}</option>`)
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
          <td><code>${acc.codigo}</code></td>
          <td><strong>${acc.nombre}</strong></td>
          <td>${acc.tipo}</td>
          <td>${acc.naturaleza}</td>
          <td>${acc.explicacion || ""}</td>
          <td>${acc.activa === false ? "Inactiva" : "Activa"}</td>
          <td>${acc.sync_status || "pending"}</td>
          <td>
            <button type="button" data-toggle-id="${acc.id}" data-next-active="${acc.activa === false}">
              ${acc.activa === false ? "Activar" : "Desactivar"}
            </button>
          </td>
        </tr>
      `
      )
      .join("");
  }

  async function refresh() {
    accounts = await getByIndex("accounts", "workspace", workspace);
    fillParentSelect();
    renderRows();
  }

  container.querySelector("#btnToggleNewAccount").addEventListener("click", () => {
    elForm.classList.toggle("hidden");
    elError.textContent = "";
    elNaturaleza.value = suggestNatureByType(elTipo.value);
  });

  container.querySelector("#btnCancelAccount").addEventListener("click", () => {
    elForm.classList.add("hidden");
    elForm.reset();
    elError.textContent = "";
  });

  elTipo.addEventListener("change", () => {
    elNaturaleza.value = suggestNatureByType(elTipo.value);
  });

  elParent.addEventListener("change", () => {
    const parent = accounts.find((a) => a.id === elParent.value);
    if (parent) {
      const suggested = suggestChildCode(parent, accounts);
      if (suggested) elCodigo.value = suggested;
      elTipo.value = parent.tipo;
      elNaturaleza.value = suggestNatureByType(parent.tipo);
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
    try {
      await createAccount({
        workspace,
        parent_id: parent ? parent.id : null,
        codigo: elCodigo.value,
        nombre: container.querySelector("#accNombre").value,
        tipo: elTipo.value,
        naturaleza: elNaturaleza.value,
        permite_movimientos: container.querySelector("#accPermiteMov").checked,
        explicacion: container.querySelector("#accExplicacion").value
      });

      elForm.reset();
      elForm.classList.add("hidden");
      await refresh();
      if (typeof onAccountsChanged === "function") onAccountsChanged();
    } catch (err) {
      elError.textContent = err.message || "No se pudo guardar la cuenta.";
    }
  });

  elRows.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-toggle-id]");
    if (!btn) return;
    const id = btn.getAttribute("data-toggle-id");
    const nextActive = btn.getAttribute("data-next-active") === "true";
    await setAccountActive(id, nextActive);
    await refresh();
    if (typeof onAccountsChanged === "function") onAccountsChanged();
  });

  refresh();
}
