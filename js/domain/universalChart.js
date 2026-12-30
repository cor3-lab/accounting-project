// 
import { getDeviceId } from "../config.js";
import {
  getRecord,
  putRecord,
  getAllRecords,
  getAllByIndex
} from "../db/indexeddb.js";

const TRACKED_FIELDS = ["nombre", "tipo", "naturaleza", "explicacion"];

function computeChanges(prev, next) {
  const changes = {};
  for (const field of TRACKED_FIELDS) {
    if (prev[field] !== next[field]) {
      changes[field] = { from: prev[field], to: next[field] };
    }
  }
  return changes;
}

function makeVersionId(codigo, version) {
  return `${codigo}@v${version}_${Date.now()}`;
}

export function activationId(workspace, codigo) {
  return `${workspace}__${codigo}`;
}

/**
 * Precarga el catálogo universal inicial (v1) si aún no existe.
 */
export async function seedUniversalCatalog(seedList = []) {
  const now = new Date().toISOString();
  const deviceId = getDeviceId();
  let created = 0;

  for (const item of seedList) {
    const codigo = String(item.codigo).trim();
    const existing = await getRecord("universal_accounts", codigo);
    if (existing) continue;

    const record = {
      codigo,
      nombre: item.nombre,
      tipo: item.tipo,
      naturaleza: item.naturaleza,
      explicacion: item.explicacion || "",
      version: 1,
      effective_from: item.effective_from || "1900-01-01",
      updated_at: now,
      device_id: deviceId,
      sync_status: "pending"
    };

    await putRecord("universal_accounts", record);
    await putRecord("account_versions", {
      id: makeVersionId(codigo, 1),
      codigo,
      version: 1,
      effective_from: record.effective_from,
      retroactive: false,
      reason: "Alta inicial en catálogo universal",
      changes: {
        nombre: { from: null, to: record.nombre },
        tipo: { from: null, to: record.tipo },
        naturaleza: { from: null, to: record.naturaleza },
        explicacion: { from: null, to: record.explicacion }
      },
      snapshot: { ...record },
      created_at: now,
      device_id: deviceId
    });
    created++;
  }

  return { created };
}

/**
 * Crea una nueva versión de una cuenta universal.
 * Si retroactive = true, registra effective_from para auditoría/reclasificación retroactiva.
 */
export async function updateUniversalAccountVersion({
  codigo,
  patch,
  reason,
  effectiveFrom = null,
  retroactive = false
}) {
  const cleanCode = String(codigo || "").trim();
  const current = await getRecord("universal_accounts", cleanCode);
  if (!current) {
    throw new Error(`La cuenta universal ${cleanCode} no existe.`);
  }
  if (!reason || !String(reason).trim()) {
    throw new Error("Indica el motivo del cambio para conservar la auditoría.");
  }

  const nextVersion = Number(current.version || 1) + 1;
  const now = new Date().toISOString();
  const deviceId = getDeviceId();

  const updated = {
    ...current,
    nombre: patch.nombre ?? current.nombre,
    tipo: patch.tipo ?? current.tipo,
    naturaleza: patch.naturaleza ?? current.naturaleza,
    explicacion: patch.explicacion ?? current.explicacion,
    version: nextVersion,
    effective_from: effectiveFrom || current.effective_from,
    updated_at: now,
    device_id: deviceId,
    sync_status: "pending"
  };

  const changes = computeChanges(current, updated);
  if (Object.keys(changes).length === 0) {
    throw new Error("No se detectaron cambios respecto a la versión actual.");
  }

  await putRecord("universal_accounts", updated);

  const versionEntry = {
    id: makeVersionId(cleanCode, nextVersion),
    codigo: cleanCode,
    version: nextVersion,
    effective_from: effectiveFrom || now.slice(0, 10),
    retroactive: Boolean(retroactive),
    reason: String(reason).trim(),
    changes,
    snapshot: { ...updated },
    created_at: now,
    device_id: deviceId
  };

  await putRecord("account_versions", versionEntry);
  return { account: updated, versionEntry };
}

/**
 * Activa o desactiva una cuenta universal para un perfil (workspace).
 */
export async function setAccountActivation(workspace, codigo, active, alias = "") {
  const cleanCode = String(codigo || "").trim();
  const uAcc = await getRecord("universal_accounts", cleanCode);
  if (!uAcc) {
    throw new Error(`Cuenta ${cleanCode} no encontrada en el catálogo universal.`);
  }

  const now = new Date().toISOString();
  const record = {
    id: activationId(workspace, cleanCode),
    workspace,
    codigo: cleanCode,
    active: Boolean(active),
    alias: String(alias || "").trim(),
    activated_version: uAcc.version,
    updated_at: now,
    sync_status: "pending"
  };

  return putRecord("account_activations", record);
}

/**
 * Lista el catálogo universal fusionado con el estado de activación del perfil activo.
 */
export async function getCatalogForWorkspace(workspace, { onlyActive = false } = {}) {
  const [universal, activations] = await Promise.all([
    getAllRecords("universal_accounts"),
    getAllByIndex("account_activations", "workspace", workspace)
  ]);

  const actMap = new Map(activations.map((a) => [a.codigo, a]));

  const rows = universal
    .map((u) => {
      const act = actMap.get(u.codigo);
      return {
        ...u,
        workspace,
        active: act ? Boolean(act.active) : false,
        alias: act?.alias || "",
        activated_version: act?.activated_version ?? null
      };
    })
    .sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }));

  return onlyActive ? rows.filter((r) => r.active) : rows;
}

/**
 * Obtiene el historial completo de versiones de una cuenta (de más nueva a más antigua).
 */
export async function getAccountVersionHistory(codigo) {
  const versions = await getAllByIndex("account_versions", "codigo", String(codigo).trim());
  return versions.sort((a, b) => b.version - a.version);
}

/**
 * Resuelve qué versión de la cuenta estaba vigente en una fecha (YYYY-MM-DD).
 * Útil para auditoría y reportes con cambios retroactivos.
 */
export async function resolveAccountAtDate(codigo, fechaISO) {
  const history = await getAccountVersionHistory(codigo);
  if (!history.length) return null;

  const asc = [...history].sort((a, b) => a.version - b.version);
  let chosen = asc[0];

  for (const v of asc) {
    if (v.effective_from && v.effective_from <= fechaISO) {
      chosen = v;
    }
  }
  return chosen.snapshot;
}
// js/domain/universalChart.js
import { getDeviceId } from "../config.js";
import {
  getRecord,
  putRecord,
  getAllRecords,
  getAllByIndex
} from "../db/indexeddb.js";

const TRACKED_FIELDS = ["nombre", "tipo", "naturaleza", "explicacion"];

function computeChanges(prev, next) {
  const changes = {};
  for (const field of TRACKED_FIELDS) {
    if (prev[field] !== next[field]) {
      changes[field] = { from: prev[field], to: next[field] };
    }
  }
  return changes;
}

function makeVersionId(codigo, version) {
  return `${codigo}@v${version}_${Date.now()}`;
}

export function activationId(workspace, codigo) {
  return `${workspace}__${codigo}`;
}

/**
 * Precarga el catálogo universal inicial (v1) si aún no existe.
 */
export async function seedUniversalCatalog(seedList = []) {
  const now = new Date().toISOString();
  const deviceId = getDeviceId();
  let created = 0;

  for (const item of seedList) {
    const codigo = String(item.codigo).trim();
    const existing = await getRecord("universal_accounts", codigo);
    if (existing) continue;

    const record = {
      codigo,
      nombre: item.nombre,
      tipo: item.tipo,
      naturaleza: item.naturaleza,
      explicacion: item.explicacion || "",
      version: 1,
      effective_from: item.effective_from || "1900-01-01",
      updated_at: now,
      device_id: deviceId,
      sync_status: "pending"
    };

    await putRecord("universal_accounts", record);
    await putRecord("account_versions", {
      id: makeVersionId(codigo, 1),
      codigo,
      version: 1,
      effective_from: record.effective_from,
      retroactive: false,
      reason: "Alta inicial en catálogo universal",
      changes: {
        nombre: { from: null, to: record.nombre },
        tipo: { from: null, to: record.tipo },
        naturaleza: { from: null, to: record.naturaleza },
        explicacion: { from: null, to: record.explicacion }
      },
      snapshot: { ...record },
      created_at: now,
      device_id: deviceId
    });
    created++;
  }

  return { created };
}

/**
 * Crea una nueva versión de una cuenta universal.
 * Si retroactive = true, registra effective_from para auditoría/reclasificación retroactiva.
 */
export async function updateUniversalAccountVersion({
  codigo,
  patch,
  reason,
  effectiveFrom = null,
  retroactive = false
}) {
  const cleanCode = String(codigo || "").trim();
  const current = await getRecord("universal_accounts", cleanCode);
  if (!current) {
    throw new Error(`La cuenta universal ${cleanCode} no existe.`);
  }
  if (!reason || !String(reason).trim()) {
    throw new Error("Indica el motivo del cambio para conservar la auditoría.");
  }

  const nextVersion = Number(current.version || 1) + 1;
  const now = new Date().toISOString();
  const deviceId = getDeviceId();

  const updated = {
    ...current,
    nombre: patch.nombre ?? current.nombre,
    tipo: patch.tipo ?? current.tipo,
    naturaleza: patch.naturaleza ?? current.naturaleza,
    explicacion: patch.explicacion ?? current.explicacion,
    version: nextVersion,
    effective_from: effectiveFrom || current.effective_from,
    updated_at: now,
    device_id: deviceId,
    sync_status: "pending"
  };

  const changes = computeChanges(current, updated);
  if (Object.keys(changes).length === 0) {
    throw new Error("No se detectaron cambios respecto a la versión actual.");
  }

  await putRecord("universal_accounts", updated);

  const versionEntry = {
    id: makeVersionId(cleanCode, nextVersion),
    codigo: cleanCode,
    version: nextVersion,
    effective_from: effectiveFrom || now.slice(0, 10),
    retroactive: Boolean(retroactive),
    reason: String(reason).trim(),
    changes,
    snapshot: { ...updated },
    created_at: now,
    device_id: deviceId
  };

  await putRecord("account_versions", versionEntry);
  return { account: updated, versionEntry };
}

/**
 * Activa o desactiva una cuenta universal para un perfil (workspace).
 */
export async function setAccountActivation(workspace, codigo, active, alias = "") {
  const cleanCode = String(codigo || "").trim();
  const uAcc = await getRecord("universal_accounts", cleanCode);
  if (!uAcc) {
    throw new Error(`Cuenta ${cleanCode} no encontrada en el catálogo universal.`);
  }

  const now = new Date().toISOString();
  const record = {
    id: activationId(workspace, cleanCode),
    workspace,
    codigo: cleanCode,
    active: Boolean(active),
    alias: String(alias || "").trim(),
    activated_version: uAcc.version,
    updated_at: now,
    sync_status: "pending"
  };

  return putRecord("account_activations", record);
}

/**
 * Lista el catálogo universal fusionado con el estado de activación del perfil activo.
 */
export async function getCatalogForWorkspace(workspace, { onlyActive = false } = {}) {
  const [universal, activations] = await Promise.all([
    getAllRecords("universal_accounts"),
    getAllByIndex("account_activations", "workspace", workspace)
  ]);

  const actMap = new Map(activations.map((a) => [a.codigo, a]));

  const rows = universal
    .map((u) => {
      const act = actMap.get(u.codigo);
      return {
        ...u,
        workspace,
        active: act ? Boolean(act.active) : false,
        alias: act?.alias || "",
        activated_version: act?.activated_version ?? null
      };
    })
    .sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }));

  return onlyActive ? rows.filter((r) => r.active) : rows;
}

/**
 * Obtiene el historial completo de versiones de una cuenta (de más nueva a más antigua).
 */
export async function getAccountVersionHistory(codigo) {
  const versions = await getAllByIndex("account_versions", "codigo", String(codigo).trim());
  return versions.sort((a, b) => b.version - a.version);
}

/**
 * Resuelve qué versión de la cuenta estaba vigente en una fecha (YYYY-MM-DD).
 * Útil para auditoría y reportes con cambios retroactivos.
 */
export async function resolveAccountAtDate(codigo, fechaISO) {
  const history = await getAccountVersionHistory(codigo);
  if (!history.length) return null;

  const asc = [...history].sort((a, b) => a.version - b.version);
  let chosen = asc[0];

  for (const v of asc) {
    if (v.effective_from && v.effective_from <= fechaISO) {
      chosen = v;
    }
  }
  return chosen.snapshot;
}
// js/domain/universalChart.js
import { getDeviceId } from "../config.js";
import {
  getRecord,
  putRecord,
  getAllRecords,
  getAllByIndex
} from "../db/indexeddb.js";

const TRACKED_FIELDS = ["nombre", "tipo", "naturaleza", "explicacion"];

function computeChanges(prev, next) {
  const changes = {};
  for (const field of TRACKED_FIELDS) {
    if (prev[field] !== next[field]) {
      changes[field] = { from: prev[field], to: next[field] };
    }
  }
  return changes;
}

function makeVersionId(codigo, version) {
  return `${codigo}@v${version}_${Date.now()}`;
}

export function activationId(workspace, codigo) {
  return `${workspace}__${codigo}`;
}

/**
 * Precarga el catálogo universal inicial (v1) si aún no existe.
 */
export async function seedUniversalCatalog(seedList = []) {
  const now = new Date().toISOString();
  const deviceId = getDeviceId();
  let created = 0;

  for (const item of seedList) {
    const codigo = String(item.codigo).trim();
    const existing = await getRecord("universal_accounts", codigo);
    if (existing) continue;

    const record = {
      codigo,
      nombre: item.nombre,
      tipo: item.tipo,
      naturaleza: item.naturaleza,
      explicacion: item.explicacion || "",
      version: 1,
      effective_from: item.effective_from || "1900-01-01",
      updated_at: now,
      device_id: deviceId,
      sync_status: "pending"
    };

    await putRecord("universal_accounts", record);
    await putRecord("account_versions", {
      id: makeVersionId(codigo, 1),
      codigo,
      version: 1,
      effective_from: record.effective_from,
      retroactive: false,
      reason: "Alta inicial en catálogo universal",
      changes: {
        nombre: { from: null, to: record.nombre },
        tipo: { from: null, to: record.tipo },
        naturaleza: { from: null, to: record.naturaleza },
        explicacion: { from: null, to: record.explicacion }
      },
      snapshot: { ...record },
      created_at: now,
      device_id: deviceId
    });
    created++;
  }

  return { created };
}

/**
 * Crea una nueva versión de una cuenta universal.
 * Si retroactive = true, registra effective_from para auditoría/reclasificación retroactiva.
 */
export async function updateUniversalAccountVersion({
  codigo,
  patch,
  reason,
  effectiveFrom = null,
  retroactive = false
}) {
  const cleanCode = String(codigo || "").trim();
  const current = await getRecord("universal_accounts", cleanCode);
  if (!current) {
    throw new Error(`La cuenta universal ${cleanCode} no existe.`);
  }
  if (!reason || !String(reason).trim()) {
    throw new Error("Indica el motivo del cambio para conservar la auditoría.");
  }

  const nextVersion = Number(current.version || 1) + 1;
  const now = new Date().toISOString();
  const deviceId = getDeviceId();

  const updated = {
    ...current,
    nombre: patch.nombre ?? current.nombre,
    tipo: patch.tipo ?? current.tipo,
    naturaleza: patch.naturaleza ?? current.naturaleza,
    explicacion: patch.explicacion ?? current.explicacion,
    version: nextVersion,
    effective_from: effectiveFrom || current.effective_from,
    updated_at: now,
    device_id: deviceId,
    sync_status: "pending"
  };

  const changes = computeChanges(current, updated);
  if (Object.keys(changes).length === 0) {
    throw new Error("No se detectaron cambios respecto a la versión actual.");
  }

  await putRecord("universal_accounts", updated);

  const versionEntry = {
    id: makeVersionId(cleanCode, nextVersion),
    codigo: cleanCode,
    version: nextVersion,
    effective_from: effectiveFrom || now.slice(0, 10),
    retroactive: Boolean(retroactive),
    reason: String(reason).trim(),
    changes,
    snapshot: { ...updated },
    created_at: now,
    device_id: deviceId
  };

  await putRecord("account_versions", versionEntry);
  return { account: updated, versionEntry };
}

/**
 * Activa o desactiva una cuenta universal para un perfil (workspace).
 */
export async function setAccountActivation(workspace, codigo, active, alias = "") {
  const cleanCode = String(codigo || "").trim();
  const uAcc = await getRecord("universal_accounts", cleanCode);
  if (!uAcc) {
    throw new Error(`Cuenta ${cleanCode} no encontrada en el catálogo universal.`);
  }

  const now = new Date().toISOString();
  const record = {
    id: activationId(workspace, cleanCode),
    workspace,
    codigo: cleanCode,
    active: Boolean(active),
    alias: String(alias || "").trim(),
    activated_version: uAcc.version,
    updated_at: now,
    sync_status: "pending"
  };

  return putRecord("account_activations", record);
}

/**
 * Lista el catálogo universal fusionado con el estado de activación del perfil activo.
 */
export async function getCatalogForWorkspace(workspace, { onlyActive = false } = {}) {
  const [universal, activations] = await Promise.all([
    getAllRecords("universal_accounts"),
    getAllByIndex("account_activations", "workspace", workspace)
  ]);

  const actMap = new Map(activations.map((a) => [a.codigo, a]));

  const rows = universal
    .map((u) => {
      const act = actMap.get(u.codigo);
      return {
        ...u,
        workspace,
        active: act ? Boolean(act.active) : false,
        alias: act?.alias || "",
        activated_version: act?.activated_version ?? null
      };
    })
    .sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }));

  return onlyActive ? rows.filter((r) => r.active) : rows;
}

/**
 * Obtiene el historial completo de versiones de una cuenta (de más nueva a más antigua).
 */
export async function getAccountVersionHistory(codigo) {
  const versions = await getAllByIndex("account_versions", "codigo", String(codigo).trim());
  return versions.sort((a, b) => b.version - a.version);
}

/**
 * Resuelve qué versión de la cuenta estaba vigente en una fecha (YYYY-MM-DD).
 * Útil para auditoría y reportes con cambios retroactivos.
 */
export async function resolveAccountAtDate(codigo, fechaISO) {
  const history = await getAccountVersionHistory(codigo);
  if (!history.length) return null;

  const asc = [...history].sort((a, b) => a.version - b.version);
  let chosen = asc[0];

  for (const v of asc) {
    if (v.effective_from && v.effective_from <= fechaISO) {
      chosen = v;
    }
  }
  return chosen.snapshot;
}
