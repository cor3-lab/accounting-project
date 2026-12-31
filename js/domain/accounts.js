// js/domain/accounts.js
// Reglas de dominio, validación, alta y edición del Plan de Cuentas

import { ACCOUNT_NATURES, ACCOUNT_TYPES, WORKSPACES, getDeviceId } from "../config.js";
import { getByIndex, openLedgerDB, putRecord } from "../db/indexeddb.js";

const CODE_REGEX = /^\d+(\.\d+)*$/;

async function deleteRecordByKey(storeName, key) {
  const db = await openLedgerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function suggestNatureByType(tipo) {
  const normalized = String(tipo || "").toUpperCase();
  if (normalized === "ACTIVO" || normalized === "GASTO") return "DEUDORA";
  if (normalized === "PASIVO" || normalized === "PATRIMONIO" || normalized === "INGRESO") {
    return "ACREEDORA";
  }
  return "DEUDORA";
}

export function suggestChildCode(parentAccount, existingAccounts = []) {
  if (!parentAccount?.codigo) return "";
  const prefix = `${parentAccount.codigo}.`;
  const children = existingAccounts
    .filter((acc) => acc.workspace === parentAccount.workspace && acc.codigo.startsWith(prefix))
    .map((acc) => acc.codigo);

  const usedSuffixes = new Set(
    children.map((code) => {
      const rest = code.slice(prefix.length);
      const firstSegment = rest.split(".")[0];
      const num = Number(firstSegment);
      return Number.isInteger(num) ? num : 0;
    })
  );

  let next = 1;
  while (usedSuffixes.has(next)) next += 1;

  const padWidth = parentAccount.codigo.split(".").length >= 2 ? 2 : 1;
  return `${prefix}${String(next).padStart(padWidth, "0")}`;
}

export function validateAccountInput(input, existingAccounts = []) {
  const errors = [];
  const workspace = String(input.workspace || "").toLowerCase();
  const codigo = String(input.codigo || "").trim();
  const nombre = String(input.nombre || "").trim();
  const tipo = String(input.tipo || "").toUpperCase();
  const naturaleza = String(input.naturaleza || "").toUpperCase();
  const explicacion = String(input.explicacion || "").trim();

  if (!WORKSPACES.includes(workspace)) {
    errors.push("Espacio inválido (usa 'personal' o 'negocio').");
  }
  if (!CODE_REGEX.test(codigo)) {
    errors.push("El código debe usar formato numérico separado por puntos (ej. 1.1.05).");
  }
  if (nombre.length < 2) {
    errors.push("El nombre de la cuenta es obligatorio.");
  }
  if (!ACCOUNT_TYPES.includes(tipo)) {
    errors.push("Tipo de cuenta inválido.");
  }
  if (!ACCOUNT_NATURES.includes(naturaleza)) {
    errors.push("Naturaleza contable inválida.");
  }
  if (explicacion.length < 5) {
    errors.push("Agrega una explicación breve del criterio de uso de la cuenta.");
  }

  const duplicate = existingAccounts.some(
    (acc) =>
      acc.workspace === workspace &&
      acc.codigo === codigo &&
      acc.id !== input.id
  );
  if (duplicate) {
    errors.push(`Ya existe la cuenta ${codigo} en el espacio ${workspace}.`);
  }

  return { valid: errors.length === 0, errors };
}

export async function accountHasEntries({ accountId, codigo, workspace }) {
  if (!workspace) return false;
  const entries = await getByIndex("entries", "workspace", workspace);
  const targetCode = codigo ? String(codigo).trim() : "";

  return entries.some((entry) =>
    (entry.lines || []).some(
      (line) =>
        (accountId && line.account_id === accountId) ||
        (targetCode && String(line.codigo || "").trim() === targetCode)
    )
  );
}

export async function createAccount(input) {
  const workspace = String(input.workspace || "").toLowerCase();
  const existing = await getByIndex("accounts", "workspace", workspace);
  const validation = validateAccountInput(input, existing);

  if (!validation.valid) {
    const error = new Error(validation.errors.join(" "));
    error.validationErrors = validation.errors;
    throw error;
  }

  const nowIso = new Date().toISOString();
  const codigo = String(input.codigo).trim();
  const record = {
    id: `${workspace}_${codigo}`,
    workspace,
    codigo,
    parent_id: input.parent_id || null,
    nombre: String(input.nombre).trim(),
    tipo: String(input.tipo).toUpperCase(),
    naturaleza: String(input.naturaleza).toUpperCase(),
    permite_movimientos: input.permite_movimientos !== false,
    explicacion: String(input.explicacion).trim(),
    activa: input.activa !== false,
    updated_at: nowIso,
    device_id: getDeviceId(),
    sync_status: "pending"
  };

  return putRecord("accounts", record);
}

export async function updateAccount(accountId, patch = {}, { allowAccountingChange = false } = {}) {
  const allByWorkspace = await Promise.all(
    WORKSPACES.map((ws) => getByIndex("accounts", "workspace", ws))
  );
  const allAccounts = allByWorkspace.flat();
  const current = allAccounts.find((acc) => acc.id === accountId);
  if (!current) throw new Error("Cuenta no encontrada.");

  const workspace = current.workspace;
  const wsAccounts = allAccounts.filter((acc) => acc.workspace === workspace);

  const nextCodigo = String(patch.codigo ?? current.codigo).trim();
  const nextNombre = String(patch.nombre ?? current.nombre).trim();
  const nextTipo = String(patch.tipo ?? current.tipo).toUpperCase();
  const nextNaturaleza = String(patch.naturaleza ?? current.naturaleza).toUpperCase();
  const nextExplicacion = String(patch.explicacion ?? current.explicacion ?? "").trim();
  const nextPermiteMov =
    typeof patch.permite_movimientos === "boolean"
      ? patch.permite_movimientos
      : current.permite_movimientos !== false;

  const validation = validateAccountInput(
    {
      id: current.id,
      workspace,
      codigo: nextCodigo,
      nombre: nextNombre,
      tipo: nextTipo,
      naturaleza: nextNaturaleza,
      explicacion: nextExplicacion
    },
    wsAccounts
  );

  if (!validation.valid) {
    const error = new Error(validation.errors.join(" "));
    error.validationErrors = validation.errors;
    throw error;
  }

  const hasEntries = await accountHasEntries({
    accountId: current.id,
    codigo: current.codigo,
    workspace
  });

  const changedTipo = nextTipo !== current.tipo;
  const changedNaturaleza = nextNaturaleza !== current.naturaleza;

  if (hasEntries && (changedTipo || changedNaturaleza) && !allowAccountingChange) {
    throw new Error(
      "Esta cuenta ya tiene asientos registrados: no se puede cambiar su tipo o naturaleza retroactivamente."
    );
  }

  const nowIso = new Date().toISOString();
  const nextId = `${workspace}_${nextCodigo}`;
  const updated = {
    ...current,
    id: nextId,
    codigo: nextCodigo,
    nombre: nextNombre,
    tipo: nextTipo,
    naturaleza: nextNaturaleza,
    permite_movimientos: nextPermiteMov,
    explicacion: nextExplicacion,
    updated_at: nowIso,
    device_id: getDeviceId(),
    sync_status: "pending"
  };

  await putRecord("accounts", updated);
  if (nextId !== current.id) {
    await deleteRecordByKey("accounts", current.id).catch(() => null);
  }

  return updated;
}

export async function setAccountActive(accountId, activa) {
  const allByWorkspace = await Promise.all(
    WORKSPACES.map((ws) => getByIndex("accounts", "workspace", ws))
  );
  const current = allByWorkspace.flat().find((acc) => acc.id === accountId);
  if (!current) throw new Error("Cuenta no encontrada.");

  const updated = {
    ...current,
    activa: Boolean(activa),
    updated_at: new Date().toISOString(),
    device_id: getDeviceId(),
    sync_status: "pending"
  };

  return putRecord("accounts", updated);
}

export function sortAndFilterAccounts(accounts = [], { query = "", onlyActive = false } = {}) {
  const q = query.trim().toLowerCase();
  return accounts
    .filter((acc) => (onlyActive ? acc.activa !== false : true))
    .filter((acc) => {
      if (!q) return true;
      return (
        acc.codigo.toLowerCase().includes(q) ||
        acc.nombre.toLowerCase().includes(q) ||
        acc.tipo.toLowerCase().includes(q) ||
        (acc.explicacion || "").toLowerCase().includes(q)
      );
    })
    .sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }));
}
```[span_8](start_span)[span_8](end_span)

---

### 2. Código completo para `js/ui/chartView.js`

```javascript
// js/ui/chartView.js
// Vista del Plan de Cuentas: búsqueda, explicación, alta, edición protegida y activar/desactivar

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

// Reemplaza por el hash SHA-256 en minúsculas de tu palabra clave de edición
const EDIT_KEYWORD_SHA256 = "PEGA_AQUI_EL_HASH_SHA256_EN_MINUSCULAS";

async function verifyEditKeyword(keyword) {
  const clean = String(keyword || "").trim();
  if (!clean || !window.crypto?.subtle) return false;
  if (!EDIT_KEYWORD_SHA256 || EDIT_KEYWORD_SHA256.startsWith("PEGA_AQUI")) {
    return false;
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(clean)
  );
  const hex = [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return hex === EDIT_KEYWORD_SHA256;
}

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
  let editingAccountId = null;
  let editingHasEntries = false;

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
            <button type="button" data-edit-id="${escapeHtml(acc.id)}">Editar</button>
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
      if (token !== renderT
