// js/ui/app.js
import { buildUniversalSeedAccounts } from "../db/seed.js";
import {
  seedUniversalCatalog,
  getCatalogForWorkspace,
  setAccountActivation
} from "../domain/universalChart.js";

const DEFAULT_ACTIVATIONS = {
  personal: ["1.1.01", "1.1.02", "1.1.03", "2.1.01", "3.1.01", "4.1.01", "4.1.02", "5.1.01", "5.1.02", "5.1.03", "5.1.04"],
  negocio: ["1.1.01", "1.1.02", "1.1.03", "1.1.04", "2.1.01", "2.1.02", "3.1.01", "3.1.02", "4.1.01", "5.1.01", "5.1.02", "5.1.03"]
};

export async function bootstrapWorkspaceCatalog(workspace) {
  await seedUniversalCatalog(buildUniversalSeedAccounts());

  const current = await getCatalogForWorkspace(workspace);
  const hasAnyActive = current.some((r) => r.active);

  if (!hasAnyActive) {
    const defaults = DEFAULT_ACTIVATIONS[workspace] || current.slice(0, 6).map((r) => r.codigo);
    for (const code of defaults) {
      if (current.some((r) => r.codigo === code)) {
        await setAccountActivation(workspace, code, true);
      }
    }
  }

  return getCatalogForWorkspace(workspace, { onlyActive: true });
}
