// js/domain/workspaces.js
// Gestión de perfiles adicionales, siembra y activación inicial en el catálogo universal

import { addWorkspace, getWorkspaces } from "../config.js";
import { putRecord } from "../db/indexeddb.js";
import { buildUniversalSeedAccounts } from "../db/seed.js";
import {
  seedUniversalCatalog,
  getCatalogForWorkspace,
  setAccountActivation
} from "./universalChart.js";

const DEFAULT_PROFILE_CODES = {
  personal: ["1.1.01", "1.1.02", "1.1.03", "2.1.01", "3.1.01", "4.1.01", "4.1.02", "5.1.01", "5.1.02", "5.1.03", "5.1.04"],
  negocio: ["1.1.01", "1.1.02", "1.1.03", "1.1.04", "2.1.01", "2.1.02", "3.1.01", "3.1.02", "4.1.01", "5.1.01", "5.1.02", "5.1.03"]
};

export async function createProfileWithSeed(
  label,
  { cloneFrom = "personal", activateCodes = null, syncAccountsStore = true } = {}
) {
  const cleanLabel = String(label || "").trim();
  if (cleanLabel.length < 2) {
    throw new Error("El nombre del perfil debe tener al menos 2 caracteres.");
  }

  const profile = await addWorkspace(cleanLabel);
  const now = new Date().toISOString();
  const cloneKey = String(cloneFrom || "personal").toLowerCase();

  // 1. Asegura que el catálogo universal exista
  const universalSeed = typeof buildUniversalSeedAccounts === "function"
    ? buildUniversalSeedAccounts()
    : [];
  await seedUniversalCatalog(universalSeed);

  // 2. Respaldo compatible en accounts (opcional para compatibilidad heredada)
  if (syncAccountsStore && universalSeed.length > 0) {
    await Promise.all(
      universalSeed.map((acc) =>
        putRecord("accounts", {
          ...acc,
          id: `${profile.id}_${acc.codigo}`,
          workspace: profile.id,
          activa: acc.activa !== false,
          updated_at: now,
          sync_status: "pending"
        })
      )
    );
  }

  // 3. Activación por defecto en account_activations
  const catalog = await getCatalogForWorkspace(profile.id);
  const catalogCodes = new Set(catalog.map((r) => r.codigo));

  const desiredCodes =
    Array.isArray(activateCodes) && activateCodes.length > 0
      ? activateCodes
      : DEFAULT_PROFILE_CODES[cloneKey] || catalog.slice(0, 6).map((r) => r.codigo);

  const codesToActivate = desiredCodes.filter((code) => catalogCodes.has(code));
  await Promise.all(
    codesToActivate.map((code) => setAccountActivation(profile.id, code, true))
  );

  return profile;
}

export function listProfileOptions() {
  return getWorkspaces();
}
