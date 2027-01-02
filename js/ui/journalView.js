// js/ui/journalView.js
// Libro Diario, reverso de asientos, Balance de Comprobación y vinculación de notas

import { NOTE_SCOPES } from "../config.js";
import { getByIndex } from "../db/indexeddb.js";
import { calculateTrialBalance, formatCents, reverseJournalEntry } from "../domain/accounting.js";
import { assignCorrelativeNoteNumbers } from "../domain/notes.js";
import { openActionMenu } from "./actionMenu.js";
import { openNotesDrawer } from "./notesHost.js";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getPeriodFromEntries(entries, fallbackPeriod) {
  if (fallbackPeriod) return fallbackPeriod;
  const firstDate = entries.find((e) => e?.fecha)?.fecha;
  if (firstDate && /^\d{4}-\d{2}/.test(firstDate)) return firstDate.slice(0, 7);
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function renderJournalView({
  container,
  workspace,
  onDataChanged,
  period,
  role = "ADMINISTRADOR",
  periodClosed = false
}) {
  let accounts = [];
  let entries = [];
  let notes = [];
  let noteLinks = [];
  let search = "";

  const safeWorkspace = escapeHtml(workspace);

  container.innerHTML = `
    <section class="journal-view">
      <header class="journal-header">
        <div>
          <h2>Libro Diario y Balance (${safeWorkspace})</h2>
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
                <th>Nota</th>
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

  function buildNoteLookup(rows) {
    const activeEntries = entries.filter((e) => !e.reversed_by);
    const { rows: allRows } = calculateTrialBalance(accounts, activeEntries);
    const orderedIds = allRows.flatMap((r) => [r.account_id, r.codigo].filter(Boolean));

    const approvedNotes = assignCorrelativeNoteNumbers(
      notes.filter(
        (n) =>
          n.alcance === NOTE_SCOPES.FINANCIAL_DISCLOSURE &&
          n.estado === "APROBADA_CIERRE"
      ),
      noteLinks,
      orderedIds
    );

    const noteNumberById = new Map(approvedNotes.map((n) => [n.id, n.numero_nota_eeff]));
    const lookup = new Map();

    for (const link of noteLinks) {
      if (link.entidad_tipo !== "CUENTA_CONTABLE") continue;
      const num = noteNumberById.get(link.nota_id);
      if (!num) continue;
      const key = String(link.entidad_id);
      if (!lookup.has(key)) lookup.set(key, new Set());
      lookup.get(key).add(num);
    }

    const rowMap = new Map();
    for (const r of rows) {
      const nums = new Set();
      if (r.account_id && lookup.has(String(r.account_id))) {
        lookup.get(String(r.account_id)).forEach((n) => nums.add(n));
      }
      if (r.codigo && lookup.has(String(r.codigo))) {
        lookup.get(String(r.codigo)).forEach((n) => nums.add(n));
      }
      rowMap.set(String(r.codigo), [...nums].sort((a, b) => a - b));
    }
    return rowMap;
  }

  function renderTrialBalance() {
    const activeEntries = entries.filter((e) => !e.reversed_by);
    const { rows, totals, balanced } = calculateTrialBalance(accounts, activeEntries);
    const withMovements = rows.filter((r) => r.debe_cents > 0 || r.haber_cents > 0);
    const noteLookup = buildNoteLookup(withMovements);

    elTbStatus.className = balanced ? "ok" : "warn";
    elTbStatus.textContent = balanced
      ? `Cuadrado — Total Debe: ${formatCents(totals.debe_cents)} | Total Haber: ${formatCents(totals.haber_cents)}`
      : `Descuadrado — Total Debe: ${formatCents(totals.debe_cents)} | Total Haber: ${formatCents(totals.haber_cents)}`;

    if (!withMovements.length) {
      elTbRows.innerHTML = `<tr><td colspan="7">Aún no hay movimientos registrados en este espacio.</td></tr>`;
      return;
    }

    elTbRows.innerHTML = withMovements
      .map((r) => {
        const noteNums = noteLookup.get(String(r.codigo)) || [];
        const entityId = r.account_id || r.codigo;
        const label = `${r.codigo} · ${r.nombre}`;
        const noteCell = noteNums.length
          ? noteNums
              .map(
                (num) =>
                  `<button type="button" class="link-note" data-note-type="CUENTA_CONTABLE" data-note-id="${escapeHtml(
                    entityId
                  )}" data-note-label="${escapeHtml(label)}">Nota ${num}</button>`
              )
              .join(", ")
          : `<button type="button" class="link-note muted" data-note-type="CUENTA_CONTABLE" data-note-id="${escapeHtml(
              entityId
            )}" data-note-label="${escapeHtml(label)}">+ Nota</button>`;

        return `
          <tr>
            <td><code>${escapeHtml(r.codigo)}</code></td>
            <td>${escapeHtml(r.nombre)}</td>
            <td>${escapeHtml(r.tipo)}</td>
            <td class="num">${formatCents(r.debe_cents)}</td>
            <td class="num">${formatCents(r.haber_cents)}</td>
            <td class="num"><strong>${formatCents(r.saldo_cents)}</strong></td>
            <td>${noteCell}</td>
          </tr>
        `;
      })
      .join("");
  }

  function renderJournal() {
    const q = search.trim().toLowerCase();
    const sorted = [...entries]
      .sort(
        (a, b) =>
          (b.fecha || "").localeCompare(a.fecha || "") ||
          (b.created_at || "").localeCompare(a.created_at || "")
      )
      .filter((entry) => {
        if (!q) return true;
        const inHeader =
          (entry.descripcion || "").toLowerCase().includes(q) ||
          (entry.referencia || "").toLowerCase().includes(q) ||
          (entry.fecha || "").includes(q);
        const inLines = (entry.lines || []).some(
          (l) =>
            (l.codigo || "").toLowerCase().includes(q) ||
            (l.nombre || "").toLowerCase().includes(q)
        );
        return inHeader || inLines;
      });

    if (!sorted.length) {
      elJournalList.innerHTML = `<p class="muted">No hay asientos que coincidan con el filtro.</p>`;
      return;
    }

    elJournalList.innerHTML = sorted
      .map((entry) => {
        const lines = entry.lines || [];
        const totalDebe = lines.reduce(
          (acc, l) => acc + (Number.isInteger(l.debe_cents) ? l.debe_cents : 0),
          0
        );
        const totalHaber = lines.reduce(
          (acc, l) => acc + (Number.isInteger(l.haber_cents) ? l.haber_cents : 0),
          0
        );

        const linesHtml = lines
          .map(
            (l) => `
            <tr>
              <td><code>${escapeHtml(l.codigo || "")}</code> ${escapeHtml(l.nombre || "")}</td>
              <td class="num">${l.debe_cents ? formatCents(l.debe_cents) : "—"}</td>
              <td class="num">${l.haber_cents ? formatCents(l.haber_cents) : "—"}</td>
            </tr>
          `
          )
          .join("");

        const statusBadge = entry.reversed_by
          ? `<span class="badge warn">Reversado</span>`
          : entry.reversal_of
          ? `<span class="badge muted">Reverso</span>`
          : `<span class="badge ok">Vigente</span>`;

        return `
          <article class="entry-card ${entry.reversed_by ? "is-reversed" : ""}">
            <div class="entry-card-head">
              <div>
                <strong>${escapeHtml(entry.fecha)}</strong> · ${escapeHtml(entry.descripcion)}
                ${entry.referencia ? `<span class="muted">(${escapeHtml(entry.referencia)})</span>` : ""}
              </div>
              <div class="entry-meta">
                ${statusBadge}
                <span class="muted">${escapeHtml(entry.sync_status || "pending")}</span>
                <button
                  type="button"
                  class="btn-kebab"
                  aria-haspopup="menu"
                  aria-expanded="false"
                  aria-label="Acciones del asiento"
                  data-menu-entry-id="${escapeHtml(entry.id)}"
                >⋮</button>
              </div>
            </div>
            <div class="table-wrap entry-lines-wrap">
              <table class="compact entry-lines-table">
                <thead>
                  <tr>
                    <th>Cuenta</th>
                    <th class="num">Debe</th>
                    <th class="num">Haber</th>
                  </tr>
                </thead>
                <tbody>${linesHtml}</tbody>
                <tfoot>
                  <tr>
                    <td><strong>Total Asiento</strong></td>
                    <td class="num"><strong>${formatCents(totalDebe)}</strong></td>
                    <td class="num"><strong>${formatCents(totalHaber)}</strong></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </article>
        `;
      })
      .join("");
  }

  async function loadNotesSafe() {
    const wsNotes = await getByIndex("accounting_notes", "workspace", workspace).catch(() => []);
    const linkGroups = await Promise.all(
      wsNotes.map((n) => getByIndex("note_links", "nota_id", n.id).catch(() => []))
    );
    return {
      notes: wsNotes,
      noteLinks: linkGroups.flat()
    };
  }

  async function refresh() {
    const [accList, entryList, notesBundle] = await Promise.all([
      getByIndex("accounts", "workspace", workspace),
      getByIndex("entries", "workspace", workspace),
      loadNotesSafe()
    ]);
    accounts = accList;
    entries = entryList;
    notes = notesBundle.notes;
    noteLinks = notesBundle.noteLinks;
    renderTrialBalance();
    renderJournal();
  }

  function openNotesForEntity(entityRef) {
    openNotesDrawer({
      container,
      workspace,
      periodo: getPeriodFromEntries(entries, period),
      entityRef,
      role,
      periodClosed,
      onSaved: async () => {
        const notesBundle = await loadNotesSafe();
        notes = notesBundle.notes;
        noteLinks = notesBundle.noteLinks;
        renderTrialBalance();
        renderJournal();
        if (typeof onDataChanged === "function") onDataChanged();
      }
    });
  }

  elSearch.addEventListener("input", (e) => {
    search = e.target.value;
    renderJournal();
  });

  elTbRows.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-note-type]");
    if (!btn) return;
    openNotesForEntity({
      entidad_tipo: btn.dataset.noteType,
      entidad_id: btn.dataset.noteId,
      label: btn.dataset.noteLabel || btn.dataset.noteId
    });
  });

  elJournalList.addEventListener("click", (e) => {
    const menuBtn = e.target.closest("button[data-menu-entry-id]");
    if (!menuBtn) return;

    const entryId = menuBtn.getAttribute("data-menu-entry-id");
    const entry = entries.find((item) => item.id === entryId);
    if (!entry) return;

    const canReverse = !entry.reversed_by && !entry.reversal_of;
    const items = [{ action: "notes", label: "Notas" }];
    if (canReverse) {
      items.push({ divider: true });
      items.push({ action: "reverse", label: "Reversar", danger: true });
    }

    openActionMenu({
      trigger: menuBtn,
      items,
      onSelect: async (action) => {
        if (action === "notes") {
          openNotesForEntity({
            entidad_tipo: "ASIENTO",
            entidad_id: entry.id,
            label: `${entry.fecha || ""} · ${entry.descripcion || entry.id}`
          });
          return;
        }

        if (action === "reverse") {
          menuBtn.disabled = true;
          try {
            await reverseJournalEntry(entry.id, "Corrección manual");
            await refresh();
            if (typeof onDataChanged === "function") onDataChanged();
          } catch (err) {
            alert(err.message || "No se pudo reversar el asiento.");
          } finally {
            if (menuBtn.isConnected) menuBtn.disabled = false;
          }
        }
      }
    });
  });

  refresh();
}
