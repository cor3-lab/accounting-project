import { NOTE_SCOPES } from "../config.js";
import { createNote, updateNote, canViewAuditNotes } from "../domain/notes.js";

export function renderNotesDrawer({
  container,
  workspace,
  periodo,
  entityRef, // { entidad_tipo: "CUENTA_CONTABLE" | "ASIENTO", entidad_id, label }
  role = "ADMINISTRADOR",
  periodClosed = false,
  onSaved,
}) {
  const allowAudit = canViewAuditNotes(role);
  let activeTab = allowAudit ? "AUDITORIA" : "EEFF";

  container.innerHTML = `
    <div class="notes-drawer">
      <div class="drawer-header">
        <strong>Notas: ${entityRef.label}</strong>
        <div class="drawer-tabs">
          ${allowAudit ? `<button type="button" data-tab="AUDITORIA" class="active">Auditoría Interna</button>` : ""}
          <button type="button" data-tab="EEFF" class="${allowAudit ? "" : "active"}">Nota EEFF</button>
        </div>
      </div>
      <form id="noteDrawerForm">
        <label>Título (máx. 150)
          <input name="titulo" maxlength="150" required ${periodClosed ? "disabled" : ""} />
        </label>
        <div id="auditFields" style="${activeTab === "AUDITORIA" ? "" : "display:none"}">
          <label>Severidad
            <select name="severidad_auditoria" ${periodClosed ? "disabled" : ""}>
              <option value="BAJO">BAJO</option>
              <option value="MEDIO">MEDIO</option>
              <option value="ALTO">ALTO</option>
              <option value="CRITICO">CRITICO</option>
            </select>
          </label>
          <label>Responsable ID
            <input name="responsable_id" ${periodClosed ? "disabled" : ""} />
          </label>
          <label>Fecha límite
            <input type="date" name="fecha_limite" ${periodClosed ? "disabled" : ""} />
          </label>
          <label>Asiento de ajuste ID (opcional)
            <input name="asiento_ajuste_id" ${periodClosed ? "disabled" : ""} />
          </label>
        </div>
        <label>Contenido (Markdown)
          <textarea name="cuerpo_markdown" rows="5" ${periodClosed ? "disabled" : ""}></textarea>
        </label>
        <button type="submit" ${periodClosed ? "disabled" : ""}>Guardar nota</button>
      </form>
    </div>
  `;

  container.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeTab = btn.dataset.tab;
      container.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b === btn));
      const auditBox = container.querySelector("#auditFields");
      if (auditBox) auditBox.style.display = activeTab === "AUDITORIA" ? "" : "none";
    });
  });

  container.querySelector("#noteDrawerForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const alcance = activeTab === "AUDITORIA" ? NOTE_SCOPES.INTERNAL_AUDIT : NOTE_SCOPES.FINANCIAL_DISCLOSURE;

    const saved = await createNote(
      {
        workspace,
        periodo_contable: periodo,
        alcance,
        titulo: fd.get("titulo"),
        cuerpo_markdown: fd.get("cuerpo_markdown"),
        severidad_auditoria: fd.get("severidad_auditoria"),
        responsable_id: fd.get("responsable_id"),
        fecha_limite: fd.get("fecha_limite"),
        asiento_ajuste_id: fd.get("asiento_ajuste_id") || null,
      },
      { links: [entityRef] }
    );
    if (onSaved) onSaved(saved);
  });
}

export async function changeAuditStatus(noteId, estado, comentario, usuarioId, periodClosed) {
  return updateNote(noteId, { estado, comentario_historial: comentario }, { usuarioId, periodClosed });
}
