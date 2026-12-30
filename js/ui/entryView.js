// js/ui/entryView.js
// Formulario de Nuevo Asiento (Partida Doble) conectado al catálogo universal activado

import { getCatalogForWorkspace } from "../domain/universalChart.js";
import { formatCents, recordJournalEntry, toCents } from "../domain/accounting.js";

export function renderEntryView({ container, workspace, onEntrySaved }) {
  let activeAccounts = [];

  container.innerHTML = `
    <section class="entry-view">
      <header class="entry-header">
        <div>
          <h2>Nuevo asiento (${workspace})</h2>
          <p class="muted">Solo muestra cuentas activadas para este perfil. Se guarda sin conexión en IndexedDB.</p>
        </div>
      </header>

      <form id="entryForm" class="card" novalidate>
        <div class="grid-3">
          <label>
            Fecha
            <input type="date" id="entryFecha" required />
          </label>
          <label>
            Referencia / Soporte (opcional)
            <input type="text" id="entryRef" placeholder="Ej. FAC-001, Recibo 12" />
          </label>
          <label>
            Descripción
            <input type="text" id="entryDesc" placeholder="Ej. Venta al contado / Pago de luz" required />
          </label>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Cuenta</th>
                <th>Debe</th>
                <th>Haber</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="entryLinesBody"></tbody>
          </table>
        </div>

        <div class="entry-footer">
          <div class="actions">
            <button type="button" id="btnAddLine">+ Línea</button>
            <button type="submit" id="btnSaveEntry">Guardar asiento</button>
          </div>
          <div id="entryBalanceMsg" class="warn">Debe: 0,00 | Haber: 0,00</div>
        </div>

        <div id="entryError" class="error-text" role="alert"></div>
      </form>
    </section>
  `;

  const elFecha = container.querySelector("#entryFecha");
  const elRef = container.querySelector("#entryRef");
  const elDesc = container.querySelector("#entryDesc");
  const elLines = container.querySelector("#entryLinesBody");
  const elBalance = container.querySelector("#entryBalanceMsg");
  const elError = container.querySelector("#entryError");

  elFecha.value = new Date().toISOString().slice(0, 10);

  function buildAccountOptions(selectedCode = "") {
    const usable = activeAccounts.filter((acc) => acc.permite_movimientos !== false);

    if (!usable.length) {
      return `<option value="">Sin cuentas activas en este perfil</option>`;
    }

    return usable
      .map((acc) => {
        const label = acc.alias ? `${acc.alias} (${acc.nombre})` : acc.nombre;
        const selected = acc.codigo === selectedCode ? "selected" : "";
        return `<option value="${acc.codigo}" ${selected}>${acc.codigo} · ${label} [v${acc.version}]</option>`;
      })
      .join("");
  }

  function addLine({ codigo = "", debe = "", haber = "" } = {}) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><select class="line-account">${buildAccountOptions(codigo)}</select></td>
      <td><input class="line-debe" type="number" step="0.01" min="0" placeholder="0.00" value="${debe}" /></td>
      <td><input class="line-haber" type="number" step="0.01" min="0" placeholder="0.00" value="${haber}" /></td>
      <td><button type="button" class="btn-remove-line" title="Quitar línea">×</button></td>
    `;
    elLines.appendChild(tr);
    updateBalance();
  }

  function updateBalance() {
    let debeCents = 0;
    let haberCents = 0;

    elLines.querySelectorAll("tr").forEach((tr) => {
      const dRaw = tr.querySelector(".line-debe").value;
      const hRaw = tr.querySelector(".line-haber").value;
      if (dRaw !== "") {
        const d = toCents(dRaw);
        if (Number.isInteger(d) && d > 0) debeCents += d;
      }
      if (hRaw !== "") {
        const h = toCents(hRaw);
        if (Number.isInteger(h) && h > 0) haberCents += h;
      }
    });

    if (debeCents > 0 && debeCents === haberCents) {
      elBalance.textContent = `Cuadra: ${formatCents(debeCents)}`;
      elBalance.className = "ok";
      return true;
    }

    elBalance.textContent = `Debe: ${formatCents(debeCents)} | Haber: ${formatCents(haberCents)}`;
    elBalance.className = "warn";
    return false;
  }

  async function loadAccounts() {
    activeAccounts = await getCatalogForWorkspace(workspace, { onlyActive: true });

    const currentRows = [...elLines.querySelectorAll("tr")];
    if (!currentRows.length) {
      addLine();
      addLine();
    } else {
      currentRows.forEach((tr) => {
        const select = tr.querySelector(".line-account");
        const prev = select.value;
        select.innerHTML = buildAccountOptions(prev);
      });
    }
  }

  container.querySelector("#btnAddLine").addEventListener("click", () => addLine());

  elLines.addEventListener("click", (e) => {
    if (!e.target.classList.contains("btn-remove-line")) return;
    if (elLines.querySelectorAll("tr").length <= 2) {
      elError.textContent = "Un asiento debe conservar al menos 2 líneas.";
      return;
    }
    e.target.closest("tr").remove();
    elError.textContent = "";
    updateBalance();
  });

  elLines.addEventListener("input", (e) => {
    if (e.target.classList.contains("line-debe") && e.target.value) {
      const haberInput = e.target.closest("tr").querySelector(".line-haber");
      if (haberInput.value) haberInput.value = "";
    }
    if (e.target.classList.contains("line-haber") && e.target.value) {
      const debeInput = e.target.closest("tr").querySelector(".line-debe");
      if (debeInput.value) debeInput.value = "";
    }
    updateBalance();
  });

  container.querySelector("#entryForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    elError.textContent = "";

    const byCode = new Map(activeAccounts.map((a) => [a.codigo, a]));
    const lines = [...elLines.querySelectorAll("tr")]
      .map((tr) => {
        const codigo = tr.querySelector(".line-account").value;
        const acc = byCode.get(codigo);
        const debeCents = toCents(tr.querySelector(".line-debe").value || 0);
        const haberCents = toCents(tr.querySelector(".line-haber").value || 0);
        return {
          account_id: acc ? `${workspace}_${acc.codigo}` : "",
          codigo,
          nombre: acc?.alias || acc?.nombre || "",
          catalog_version: acc?.version ?? 1,
          debe_cents: Number.isInteger(debeCents) ? debeCents : 0,
          haber_cents: Number.isInteger(haberCents) ? haberCents : 0
        };
      })
      .filter((l) => l.debe_cents > 0 || l.haber_cents > 0);

    try {
      await recordJournalEntry({
        workspace,
        fecha: elFecha.value,
        referencia: elRef.value,
        descripcion: elDesc.value,
        lines
      });

      elDesc.value = "";
      elRef.value = "";
      elLines.innerHTML = "";
      addLine();
      addLine();
      if (typeof onEntrySaved === "function") onEntrySaved();
    } catch (err) {
      elError.textContent = err.message || "No se pudo guardar el asiento.";
    }
  });

  loadAccounts();
}
