// js/ui/chartView.js
// Vista del Plan de Cuentas: búsqueda, explicación, alta, edición protegida, activar/desactivar y notas

import { ACCOUNT_NATURES, ACCOUNT_TYPES } from "../config.js";
import { getByIndex } from "../db/indexeddb.js";
import {
  accountHasEntries,
  createAccount,
  setAccountActive,
  sortAndFilterAccounts,
  suggestChildCode,
  suggestNatureByType,
  updateAccount
} from "../domain/accounts.js";
import { getCatalogForWorkspace } from "../domain/universalChart.js";
import { openActionMenu } from "./actionMenu.js";
import { openNotesDrawer } from "./notesHost.js";

// Hash SHA-256 en minúsculas de la palabra clave de edición
const EDIT_KEYWORD_SHA256 = "1382c53cfd1cda9156322469ece2f03dbfc0beab85893fc35ae9b359f98b3844";

function isKeywordHashConfigured() {
  return (
    typeof EDIT_KEYWORD_SHA256 === "string" &&
    /^[0-9a-f]{64}$/i.test(EDIT_KEYWORD_SHA256.trim())
  );
}

async function verifyEditKeyword(keyword) {
  const clean = String(keyword || "").trim();
  if (!clean || !window.crypto?.subtle) {
    return { ok: false, reason: "missing_input" };
  }
  if (!isKeywordHashConfigured()) {
    return { ok: false, reason: "unconfigured" };
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(clean)
  );
  const hex = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return {
    ok: hex.toLowerCase() === EDIT_KEYWORD_SHA256.trim().toLowerCase(),
    reason: "mismatch"
  };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getCurrentPeriod(period) {
  if (period) return period;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function renderChartView({
  container,
  workspace,
  onAccountsChanged,
  period,
  role = "ADMINISTRADOR",
  periodClosed = false
}) {
  let accounts = [];
  let query = "";
  let onlyActive = false;
  let renderToken = 0;
  let editingAccountId = null;
  let editingHasEntries = false;

  const safeWorkspace = escapeHtml(workspace);
  const currentPeriod = getCurrentPeriod(period);

  container.innerHTML = `
    <section class="chart-view">
      <header class="chart-header">
        <div>
          <h2>Plan de Cuentas (${safeWorkspace})</h2>
          <p class="muted">Consulta criterios contables o agrega nuevas cuentas sin duplicar códigos.</p>
        </div>
        <button type="button" id="btnToggleNewAccount">+ Nueva Cuenta</button>
      </header>

      <div class="chart-toolbar">
        <input type="search" id="chartSearch" placeholder="Buscar por código, nombre o explicación..." />
        <label>
          <input type="checkbox" id="chartOnlyActive" />
          Solo Activas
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

      <form id="editAccountForm" class="card hidden" novalidate>
        <h3>Editar cuenta en ${safeWorkspace}</h3>
        <p id="editEntriesNotice" class="muted hidden">
          Esta cuenta ya tiene asientos registrados: tipo y naturaleza quedan protegidos por defecto.
        </p>
        <div class="grid-2">
          <label>
            Código
            <input type="text" id="editCodigo" required />
          </label>
          <label>
            Nombre
            <input type="text" id="editNombre" required />
          </label>
          <label>
            Tipo
            <select id="editTipo">
              ${ACCOUNT_TYPES.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("")}
            </select>
          </label>
          <label>
            Naturaleza
            <select id="editNaturaleza">
              ${ACCOUNT_NATURES.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join("")}
            </select>
          </label>
          <label class="checkbox-inline">
            <input type="checkbox" id="editPermiteMov" />
            Permite movimientos directos
          </label>
          <label id="editForceWrap" class="checkbox-inline hidden">
            <input type="checkbox" id="editForceAccounting" />
            Forzar reclasificación contable
          </label>
        </div>
        <label>
          Explicación / criterio de uso
          <textarea id="editExplicacion" rows="2" required></textarea>
        </label>
        <label>
          Palabra clave de autorización
          <input type="password" id="editKeyword" autocomplete="off" placeholder="Ingresa la palabra clave" required />
        </label>
        <div id="editFormError" class="error-text" role="alert"></div>
        <div class="actions">
          <button type="submit" id="btnUpdateAccount">Guardar cambios</button>
          <button type="button" id="btnCancelEdit">Cancelar</button>
        </div>
      </form>

      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Código</th>
              <th>Cuenta</th>
              <th>Tipo / Naturaleza</th>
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

  const elEditForm = container.querySelector("#editAccountForm");
  const elEditNotice = container.querySelector("#editEntriesNotice");
  const elEditCodigo = container.querySelector("#editCodigo");
  const elEditNombre = container.querySelector("#editNombre");
  const elEditTipo = container.querySelector("#editTipo");
  const elEditNaturaleza = container.querySelector("#editNaturaleza");
  const elEditPermiteMov = container.querySelector("#editPermiteMov");
  const elEditForceWrap = container.querySelector("#editForceWrap");
  const elEditForceAccounting = container.querySelector("#editForceAccounting");
  const elEditExplicacion = container.querySelector("#editExplicacion");
  const elEditKeyword = container.querySelector("#editKeyword");
  const elEditError = container.querySelector("#editFormError");
  const elBtnUpdate = container.querySelector("#btnUpdateAccount");
  const elBtnCancelEdit = container.querySelector("#btnCancelEdit");

  const elRows = container.querySelector("#chartRows");
  const elSearch = container.querySelector("#chartSearch");
  const elOnlyActive = container.querySelector("#chartOnlyActive");

  let codeWasSuggested = false;

  function isStillMounted() {
    return container.isConnected && container.querySelector("#chartRows") === elRows;
  }

  function closeEditForm() {
    editingAccountId = null;
    editingHasEntries = false;
    elEditForm.classList.add("hidden");
    elEditForm.reset();
    elEditNotice.classList.add("hidden");
    elEditForceWrap.classList.add("hidden");
    elEditTipo.disabled = false;
    elEditNaturaleza.disabled = false;
    elEditError.textContent = "";
  }

  async function openEditAccountForm(acc) {
    if (!acc) return;
    elForm.classList.add("hidden");
    editingAccountId = acc.id;
    elEditCodigo.value = acc.codigo || "";
    elEditNombre.value = acc.nombre || "";
    elEditTipo.value = acc.tipo || ACCOUNT_TYPES[0];
    elEditNaturaleza.value = acc.naturaleza || ACCOUNT_NATURES[0];
    elEditPermiteMov.checked = acc.permite_movimientos !== false;
    elEditExplicacion.value = acc.explicacion || "";
    elEditKeyword.value = "";
    elEditError.textContent = "";
    elEditForceAccounting.checked = false;

    editingHasEntries = await accountHasEntries({
      accountId: acc.id,
      codigo: acc.codigo,
      workspace
    });

    elEditNotice.classList.toggle("hidden", !editingHasEntries);
    elEditForceWrap.classList.toggle("hidden", !editingHasEntries);
    elEditTipo.disabled = editingHasEntries;
    elEditNaturaleza.disabled = editingHasEntries;

    elEditForm.classList.remove("hidden");
    elEditKeyword.focus();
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
      elRows.innerHTML = `<tr><td colspan="6">No hay cuentas que coincidan con el filtro.</td></tr>`;
      return;
    }

    elRows.innerHTML = filtered
      .map((acc) => {
        const isInactive = acc.activa === false;
        const syncStatus = acc.sync_status || "pending";
        const syncBadgeClass =
          syncStatus === "synced" ? "ok" : syncStatus === "error" ? "err" : "warn";

        return `
          <tr class="${isInactive ? "is-inactive" : ""}">
            <td><code>${escapeHtml(acc.codigo)}</code></td>
            <td>
              <strong>${escapeHtml(acc.nombre)}</strong>
              ${acc.explicacion ? `<div class="muted account-explanation">${escapeHtml(acc.explicacion)}</div>` : ""}
            </td>
            <td>
              <span class="type-nature-cell">
                <span class="acc-type">${escapeHtml(acc.tipo)}</span>
                <span class="acc-sep" aria-hidden="true">·</span>
                <span class="acc-nature">${escapeHtml(acc.naturaleza)}</span>
              </span>
            </td>
            <td>
              <span class="badge ${isInactive ? "err" : "ok"}">
                ${isInactive ? "Inactiva" : "Activa"}
              </span>
            </td>
            <td>
              <span class="badge ${syncBadgeClass}">
                ${escapeHtml(syncStatus)}
              </span>
            </td>
            <td>
              <button
                type="button"
                class="btn-kebab"
                aria-haspopup="menu"
                aria-expanded="false"
                aria-label="Acciones de cuenta"
                data-menu-account-id="${escapeHtml(acc.id)}"
              >⋮</button>
            </td>
          </tr>
        `;
      })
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
      elRows.innerHTML = `<tr><td colspan="6" class="error-text">${escapeHtml(
        err && err.message ? err.message : "No se pudieron cargar las cuentas."
      )}</td></tr>`;
    }
  }

  container.querySelector("#btnToggleNewAccount").addEventListener("click", () => {
    closeEditForm();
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

  elBtnCancelEdit.addEventListener("click", closeEditForm);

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

  elEditForceAccounting.addEventListener("change", () => {
    const unlocked = !editingHasEntries || elEditForceAccounting.checked;
    elEditTipo.disabled = !unlocked;
    elEditNaturaleza.disabled = !unlocked;
  });

  elEditForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!editingAccountId) return;
    elEditError.textContent = "";

    if (elBtnUpdate) elBtnUpdate.disabled = true;
    if (elBtnCancelEdit) elBtnCancelEdit.disabled = true;

    try {
      const auth = await verifyEditKeyword(elEditKeyword.value);
      if (!auth.ok) {
        elEditError.textContent =
          auth.reason === "unconfigured"
            ? "Configura EDIT_KEYWORD_SHA256 antes de guardar cambios."
            : "Palabra clave incorrecta. No se aplicaron cambios.";
        return;
      }

      const allowAccountingChange = editingHasEntries && elEditForceAccounting.checked;
      await updateAccount(
        editingAccountId,
        {
          codigo: elEditCodigo.value,
          nombre: elEditNombre.value,
          tipo: elEditTipo.value,
          naturaleza: elEditNaturaleza.value,
          permite_movimientos: elEditPermiteMov.checked,
          explicacion: elEditExplicacion.value
        },
        { allowAccountingChange }
      );

      closeEditForm();
      await refresh();
      if (typeof onAccountsChanged === "function") onAccountsChanged();
    } catch (err) {
      elEditError.textContent = err.message || "No se pudieron guardar los cambios.";
    } finally {
      if (elBtnUpdate) elBtnUpdate.disabled = false;
      if (elBtnCancelEdit) elBtnCancelEdit.disabled = false;
    }
  });

  elRows.addEventListener("click", (e) => {
    const menuBtn = e.target.closest("button[data-menu-account-id]");
    if (!menuBtn) return;

    const id = menuBtn.getAttribute("data-menu-account-id");
    const acc = accounts.find((a) => a.id === id);
    if (!acc) return;

    const isInactive = acc.activa === false;

    openActionMenu({
      trigger: menuBtn,
      items: [
        { action: "edit", label: "Editar" },
        { action: "notes", label: "Notas" },
        { divider: true },
        {
          action: "toggle",
          label: isInactive ? "Activar" : "Desactivar",
          danger: !isInactive
        }
      ],
      onSelect: async (action) => {
        if (action === "edit") {
          await openEditAccountForm(acc);
          return;
        }

        if (action === "notes") {
          openNotesDrawer({
            container,
            workspace,
            periodo: currentPeriod,
            entityRef: {
              entidad_tipo: "CUENTA_CONTABLE",
              entidad_id: acc.id,
              label: `${acc.codigo || ""} · ${acc.nombre || ""}`
            },
            role,
            periodClosed,
            onSaved: () => {
              if (typeof onAccountsChanged === "function") onAccountsChanged();
            }
          });
          return;
        }

        if (action === "toggle") {
          menuBtn.disabled = true;
          elError.textContent = "";
          try {
            await setAccountActive(acc.id, isInactive);
            await refresh();
            if (typeof onAccountsChanged === "function") onAccountsChanged();
          } catch (err) {
            if (isStillMounted()) {
              elError.textContent =
                err && err.message
                  ? err.message
                  : "No se pudo actualizar el estado de la cuenta.";
            }
          } finally {
            if (menuBtn.isConnected) menuBtn.disabled = false;
          }
        }
      }
    });
  });

  refresh();
}
