// js/domain/accounts.js
// Reglas de dominio, validación y alta del Plan de Cuentas

import { ACCOUNT_NATURES, ACCOUNT_TYPES, WORKSPACES, getDeviceId } from "../config.js";
import { getByIndex, putRecord } from "../db/indexeddb.js";

const CODE_REGEX = /^\d+(\.\d+)*$/;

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
