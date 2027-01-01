// js/domain/accounts.js
// Reglas de dominio, validación, alta y edición del Plan de Cuentas

import { ACCOUNT_NATURES, ACCOUNT_TYPES, WORKSPACES, getDeviceId } from "../config.js";
import { getByIndex, openLedgerDB, putRecord } from "../db/indexeddb.js";

const CODE_REGEX = /^\d+(\.\d+)*$/;

const DEFAULT_DEPS = {
  getByIndex,
  putRecord,
  openLedgerDB,
  getDeviceId,
  workspaces: WORKSPACES
};

function resolveDeps(deps = {}) {
  return { ...DEFAULT_DEPS, ...deps };
}

async function deleteRecordByKey(storeName, key, openDbFn = openLedgerDB) {
  const db = await openDbFn();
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

export function validateAccountInput(input, existingAccounts = [], workspaces = WORKSPACES) {
  const errors = [];
  const workspace = String(input.workspace || "").toLowerCase();
  const codigo = String(input.codigo || "").trim();
  const nombre = String(input.nombre || "").trim();
  const tipo = String(input.tipo || "").toUpperCase();
  const naturaleza = String(input.naturaleza || "").toUpperCase();
  const explicacion = String(input.explicacion || "").trim();

  if (!workspaces.includes(workspace)) {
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

export async function accountHasEntries({ accountId, codigo, workspace }, deps = DEFAULT_DEPS) {
  const { getByIndex: getByIndexFn } = resolveDeps(deps);
  if (!workspace) return false;
  const entries = await getByIndexFn("entries", "workspace", workspace);
  const targetCode = codigo ? String(codigo).trim() : "";

  return entries.some((entry) =>
    (entry.lines || []).some(
      (line) =>
        (accountId && line.account_id === accountId) ||
        (targetCode && String(line.codigo || "").trim() === targetCode)
    )
  );
}

export async function createAccount(input, deps = DEFAULT_DEPS) {
  const {
    getByIndex: getByIndexFn,
    putRecord: putRecordFn,
    getDeviceId: getDeviceIdFn,
    workspaces
  } = resolveDeps(deps);

  const workspace = String(input.workspace || "").toLowerCase();
  const existing = await getByIndexFn("accounts", "workspace", workspace);
  const validation = validateAccountInput(input, existing, workspaces);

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
    device_id: getDeviceIdFn(),
    sync_status: "pending"
  };

  return putRecordFn("accounts", record);
}

export async function updateAccount(
  accountId,
  patch = {},
  { allowAccountingChange = false } = {},
  deps = DEFAULT_DEPS
) {
  const {
    getByIndex: getByIndexFn,
    putRecord: putRecordFn,
    openLedgerDB: openLedgerDbFn,
    deleteRecordByKey: deleteRecordByKeyFn,
    getDeviceId: getDeviceIdFn,
    workspaces
  } = resolveDeps(deps);

  const allByWorkspace = await Promise.all(
    workspaces.map((ws) => getByIndexFn("accounts", "workspace", ws))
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
    wsAccounts,
    workspaces
  );

  if (!validation.valid) {
    const error = new Error(validation.errors.join(" "));
    error.validationErrors = validation.errors;
    throw error;
  }

  const hasEntries = await accountHasEntries(
    {
      accountId: current.id,
      codigo: current.codigo,
      workspace
    },
    { getByIndex: getByIndexFn }
  );

  const changedCodigo = nextCodigo !== current.codigo;
  const changedTipo = nextTipo !== current.tipo;
  const changedNaturaleza = nextNaturaleza !== current.naturaleza;

  if (hasEntries && changedCodigo) {
    throw new Error(
      "Esta cuenta ya tiene asientos registrados: no se puede cambiar su código sin romper el historial."
    );
  }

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
    device_id: getDeviceIdFn(),
    sync_status: "pending"
  };

  await putRecordFn("accounts", updated);
  if (nextId !== current.id) {
    if (typeof deleteRecordByKeyFn === "function") {
      await deleteRecordByKeyFn("accounts", current.id).catch(() => null);
    } else {
      await deleteRecordByKey("accounts", current.id, openLedgerDbFn).catch(() => null);
    }
  }

  return updated;
}

export async function setAccountActive(accountId, activa, deps = DEFAULT_DEPS) {
  const {
    getByIndex: getByIndexFn,
    putRecord: putRecordFn,
    getDeviceId: getDeviceIdFn,
    workspaces
  } = resolveDeps(deps);

  const allByWorkspace = await Promise.all(
    workspaces.map((ws) => getByIndexFn("accounts", "workspace", ws))
  );
  const current = allByWorkspace.flat().find((acc) => acc.id === accountId);
  if (!current) throw new Error("Cuenta no encontrada.");

  const updated = {
    ...current,
    activa: Boolean(activa),
    updated_at: new Date().toISOString(),
    device_id: getDeviceIdFn(),
    sync_status: "pending"
  };

  return putRecordFn("accounts", updated);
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
