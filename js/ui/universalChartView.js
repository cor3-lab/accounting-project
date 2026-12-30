// js/ui/universalChartView.js
import {
  getCatalogForWorkspace,
  setAccountActivation,
  updateUniversalAccountVersion,
  getAccountVersionHistory
} from "../domain/universalChart.js";

export function renderVersionDiff(changes = {}) {
  return Object.entries(changes)
    .map(
      ([field, diff]) =>
        `<li><strong>${field}</strong>: <code>${diff.from ?? "—"}</code> → <code>${diff.to ?? "—"}</code></li>`
    )
    .join("");
}

export async function renderUniversalChart(containerEl, workspace, onChange) {
  const rows = await getCatalogForWorkspace(workspace);

  containerEl.innerHTML = `
    <table class="table">
      <thead>
        <tr>
          <th>Activa</th>
          <th>Código</th>
          <th>Cuenta</th>
          <th>Tipo / Naturaleza</th>
          <th>Versión</th>
          <th>Acciones</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (r) => `
          <tr>
            <td>
              <input type="checkbox" data-toggle="${r.codigo}" ${r.active ? "checked" : ""} />
            </td>
            <td>${r.codigo}</td>
            <td>
              <strong>${r.alias || r.nombre}</strong>
              ${r.alias ? `<small>(${r.nombre})</small>` : ""}
              <div class="muted">${r.explicacion || ""}</div>
            </td>
            <td>${r.tipo} · ${r.naturaleza}</td>
            <td>v${r.version}</td>
            <td>
              <button type="button" data-history="${r.codigo}">Historial</button>
              <button type="button" data-edit="${r.codigo}">Nueva versión</button>
            </td>
          </tr>
        `
          )
          .join("")}
      </tbody>
    </table>
    <div id="version-drawer" class="card hidden"></div>
  `;

  containerEl.querySelectorAll("[data-toggle]").forEach((cb) => {
    cb.addEventListener("change", async () => {
      await setAccountActivation(workspace, cb.dataset.toggle, cb.checked);
      if (typeof onChange === "function") await onChange();
    });
  });

  containerEl.querySelectorAll("[data-history]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const code = btn.dataset.history;
      const hist = await getAccountVersionHistory(code);
      const drawer = containerEl.querySelector("#version-drawer");
      drawer.classList.remove("hidden");
      drawer.innerHTML = `
        <h3>Historial de versiones — ${code}</h3>
        ${hist
          .map(
            (h) => `
          <article class="version-item">
            <strong>v${h.version}</strong> · Vigencia: <code>${h.effective_from}</code>
            ${h.retroactive ? `<span class="badge warn">Retroactivo</span>` : ""}
            <p>${h.reason}</p>
            <ul>${renderVersionDiff(h.changes)}</ul>
          </article>
        `
          )
          .join("")}
      `;
    });
  });

  containerEl.querySelectorAll("[data-edit]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const code = btn.dataset.edit;
      const current = rows.find((x) => x.codigo === code);
      const nombre = prompt("Nuevo nombre de cuenta:", current.nombre);
      if (nombre === null) return;
      const reason = prompt("Motivo del cambio (obligatorio):", "Ajuste de nomenclatura");
      if (!reason) return;
      const retroactive = confirm("¿Aplicar como cambio retroactivo con fecha de vigencia?");
      const effectiveFrom = retroactive
        ? prompt("Fecha de vigencia (YYYY-MM-DD):", new Date().toISOString().slice(0, 10))
        : new Date().toISOString().slice(0, 10);

      await updateUniversalAccountVersion({
        codigo: code,
        patch: { nombre },
        reason,
        effectiveFrom,
        retroactive
      });

      await renderUniversalChart(containerEl, workspace, onChange);
      if (typeof onChange === "function") await onChange();
    });
  });
}
