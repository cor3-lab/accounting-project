// js/ui/universalChartView.js
import {
  getCatalogForWorkspace,
  setAccountActivation,
  updateUniversalAccountVersion,
  getAccountVersionHistory
} from "../domain/universalChart.js";
import { openActionMenu } from "./actionMenu.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderVersionDiff(changes = {}) {
  return Object.entries(changes)
    .map(
      ([field, diff]) =>
        `<li><strong>${escapeHtml(field)}</strong>: <code>${escapeHtml(diff.from ?? "—")}</code> → <code>${escapeHtml(diff.to ?? "—")}</code></li>`
    )
    .join("");
}

export async function renderUniversalChart(containerEl, workspace, onChange) {
  const rows = await getCatalogForWorkspace(workspace);

  containerEl.innerHTML = `
    <div class="table-wrap">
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
                <input type="checkbox" data-toggle="${escapeHtml(r.codigo)}" ${r.active ? "checked" : ""} />
              </td>
              <td><code>${escapeHtml(r.codigo)}</code></td>
              <td>
                <strong>${escapeHtml(r.alias || r.nombre)}</strong>
                ${r.alias ? `<small>(${escapeHtml(r.nombre)})</small>` : ""}
                <div class="muted">${escapeHtml(r.explicacion || "")}</div>
              </td>
              <td>${escapeHtml(r.tipo)} · ${escapeHtml(r.naturaleza)}</td>
              <td>v${escapeHtml(r.version)}</td>
              <td>
                <button
                  type="button"
                  class="btn-kebab"
                  aria-haspopup="menu"
                  aria-expanded="false"
                  aria-label="Acciones de cuenta universal"
                  data-menu-code="${escapeHtml(r.codigo)}"
                >⋮</button>
              </td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    </div>
    <div id="version-drawer" class="card hidden"></div>
  `;

  containerEl.querySelectorAll("[data-toggle]").forEach((cb) => {
    cb.addEventListener("change", async () => {
      await setAccountActivation(workspace, cb.dataset.toggle, cb.checked);
      if (typeof onChange === "function") await onChange();
    });
  });

  const tbody = containerEl.querySelector("tbody");
  tbody?.addEventListener("click", (e) => {
    const menuBtn = e.target.closest("button[data-menu-code]");
    if (!menuBtn) return;

    const code = menuBtn.getAttribute("data-menu-code");
    const current = rows.find((x) => x.codigo === code);
    if (!current) return;

    openActionMenu({
      trigger: menuBtn,
      items: [
        { action: "history", label: "Historial" },
        { action: "edit", label: "Nueva versión" }
      ],
      onSelect: async (action) => {
        if (action === "history") {
          const hist = await getAccountVersionHistory(code);
          const drawer = containerEl.querySelector("#version-drawer");
          drawer.classList.remove("hidden");
          drawer.innerHTML = `
            <div class="drawer-header">
              <h3>Historial de versiones — ${escapeHtml(code)}</h3>
              <button type="button" id="btnCloseVersionDrawer">Cerrar</button>
            </div>
            ${hist
              .map(
                (h) => `
              <article class="version-item">
                <strong>v${escapeHtml(h.version)}</strong> · Vigencia: <code>${escapeHtml(h.effective_from)}</code>
                ${h.retroactive ? `<span class="badge warn">Retroactivo</span>` : ""}
                <p>${escapeHtml(h.reason)}</p>
                <ul>${renderVersionDiff(h.changes)}</ul>
              </article>
            `
              )
              .join("")}
          `;
          drawer.querySelector("#btnCloseVersionDrawer")?.addEventListener("click", () => {
            drawer.classList.add("hidden");
            drawer.innerHTML = "";
          });
          return;
        }

        if (action === "edit") {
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
        }
      }
    });
  });
}
