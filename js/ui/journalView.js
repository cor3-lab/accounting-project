// js/ui/journalView.js
// Libro Diario, reverso de asientos y Balance de Comprobación

import { getByIndex } from "../db/indexeddb.js";
import { calculateTrialBalance, formatCents, reverseJournalEntry } from "../domain/accounting.js";

export function renderJournalView({ container, workspace, onDataChanged }) {
  let accounts = [];
  let entries = [];
  let search = "";

  container.innerHTML = `
    <section class="journal-view">
      <header class="journal-header">
        <div>
          <h2>Libro Diario y Balance (${workspace})</h2>
          <p class="muted">Auditoría cronológica, reversos contables y sumas y saldos en tiempo real.</p>
        </div>
        <input type="search" id="journalSearch" placeholder="Buscar por descripción, referencia o cuenta..." />
      </header>

      <div class="card">
        <h3>Balance de Comprobación</h3>
        <div id="trialBalanceStatus" class="muted"></div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Cuenta</th>
                <th>Tipo</th>
                <th>Debe</th>
                <th>Haber</th>
                <th>Saldo</th>
              </tr>
            </thead>
            <tbody id="trialBalanceRows"></tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <h3>Libro Diario</h3>
        <div id="journalList"></div>
      </div>
    </section>
  `;

  const elSearch = container.querySelector("#journalSearch");
  const elTbStatus = container.querySelector("#trialBalanceStatus");
  const elTbRows = container.querySelector("#trialBalanceRows");
  const elJournalList = container.querySelector("#journalList");

  function renderTrialBalance() {
    const activeEntries = entries.filter((e) => !e.reversed_by);
    const { rows, totals, balanced } = calculateTrialBalance(accounts, activeEntries);
    const withMovements = rows.filter((r) => r.debe_cents > 0 || r.haber_cents > 0);

    elTbStatus.className = balanced ? "ok" : "warn";
    elTbStatus.textContent = balanced
      ? `Cuadrado — Total Debe: ${formatCents(totals.debe_cents)} | Total Haber: ${formatCents(totals.haber_cents)}`
      : `Descuadrado — Total Debe: ${formatCents(totals.debe_cents)} | Total Haber: ${formatCents(totals.haber_cents)}`;

    if (!withMovements.length) {
      elTbRows.innerHTML = `<tr><td colspan="6">Aún no hay movimientos registrados en este espacio.</td></tr>`;
      return;
    }

    elTbRows.innerHTML = withMovements
      .map(
        (r) => `
        <tr>
          <td><code>${r.codigo}</code></td>
          <td>${r.nombre}</td>
          <td>${r.tipo}</td>
          <td>${formatCents(r.debe_cents)}</td>
          <td>${formatCents(r.haber_cents)}</td>
          <td><strong>${formatCents(r.saldo_cents)}</strong></td>
        </tr>
      `
      )
      .join("");
  }

  function renderJournal() {
    const q = search.trim().toLowerCase();
    const sorted = [...entries]
      .sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "") || (b.created_at || "").localeCompare(a.created_at || ""))
      .filter((entry) => {
        if (!q) return true;
        const inHeader =
          (entry.descripcion || "").toLowerCase().includes(q) ||
          (entry.referencia || "").toLowerCase().includes(q) ||
          (entry.fecha || "").includes(q);
        const inLines = (entry.lines || []).some(
          (l) => (l.codigo || "").toLowerCase().includes(q) || (l.nombre || "").toLowerCase().includes(q)
        );
        return inHeader || inLines;
      });

    if (!sorted.length) {
      elJournalList.innerHTML = `<p class="muted">No hay asientos que coincidan con el filtro.</p>`;
      return;
    }

    elJournalList.innerHTML = sorted
      .map((entry) => {
        const linesHtml = (entry.lines || [])
          .map(
            (l) => `
            <tr>
              <td><code>${l.codigo || ""}</code> ${l.nombre || ""}</td>
              <td>${l.debe_cents ? formatCents(l.debe_cents) : "—"}</td>
              <td>${l.haber_cents ? formatCents(l.haber_cents) : "—"}</td>
            </tr>
          `
          )
          .join("");

        const statusBadge = entry.reversed_by
          ? `<span class="badge warn">Reversado</span>`
          : entry.reversal_of
          ? `<span class="badge muted">Reverso</span>`
          : `<span class="badge ok">Vigente</span>`;

        const canReverse = !entry.reversed_by && !entry.reversal_of;

        return `
          <article class="entry-card ${entry.reversed_by ? "is-reversed" : ""}">
            <div class="entry-card-head">
              <div>
                <strong>${entry.fecha}</strong> · ${entry.descripcion}
                ${entry.referencia ? `<span class="muted">(${entry.referencia})</span>` : ""}
              </div>
              <div class="entry-meta">
                ${statusBadge}
                <span class="muted">${entry.sync_status || "pending"}</span>
                ${
                  canReverse
                    ? `<button type="button" class="btn-reverse" data-entry-id="${entry.id}">Reversar</button>`
                    : ""
                }
              </div>
            </div>
            <table class="compact">
              <tbody>${linesHtml}</tbody>
            </table>
          </article>
        `;
      })
      .join("");
  }

  async function refresh() {
    [accounts, entries] = await Promise.all([
      getByIndex("accounts", "workspace", workspace),
      getByIndex("entries", "workspace", workspace)
    ]);
    renderTrialBalance();
    renderJournal();
  }

  elSearch.addEventListener("input", (e) => {
    search = e.target.value;
    renderJournal();
  });

  elJournalList.addEventListener("click", async (e) => {
    const btn = e.target.closest("button.btn-reverse");
    if (!btn) return;
    const entryId = btn.getAttribute("data-entry-id");
    try {
      await reverseJournalEntry(entryId, "Corrección manual");
      await refresh();
      if (typeof onDataChanged === "function") onDataChanged();
    } catch (err) {
      alert(err.message || "No se pudo reversar el asiento.");
    }
  });

  refresh();
}
