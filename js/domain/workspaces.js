// js/domain/workspaces.js
// Gestión de perfiles adicionales y siembra inicial en el almacén accounts

import { addWorkspace, getWorkspaces } from "../config.js";
import { putRecord } from "../db/indexeddb.js";
import { buildUniversalSeedAccounts } from "../db/seed.js";

export async function createProfileWithSeed(label, { cloneFrom = "personal" } = {}) {
  const profile = addWorkspace(label);
  const now = new Date().toISOString();

  const baseAccounts = buildUniversalSeedAccounts(cloneFrom);
  for (const acc of baseAccounts) {
    const newAccount = {
      ...acc,
      id: `${profile.id}_${acc.codigo}`,
      workspace: profile.id,
      activa: acc.activa !== false,
      updated_at: now,
      sync_status: "pending"
    };
    await putRecord("accounts", newAccount);
  }

  return profile;
}

export function listProfileOptions() {
  return getWorkspaces();
}
