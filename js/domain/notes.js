// js/domain/notes.js
import { getRecord, getByIndex, putRecord } from "../db/indexeddb.js";
import {
  NOTE_SCOPES,
  AUDIT_SEVERITIES,
  AUDIT_AUTHORIZED_ROLES,
  getDeviceId,
} from "../config.js";

export { NOTE_SCOPES };

export const AUDIT_TRANSITIONS = Object.freeze({
  ABIERTA: ["EN_DESCARGO", "PENDIENTE_AJUSTE", "ARCHIVADA"],
  EN_DESCARGO: ["PENDIENTE_AJUSTE", "VALIDADA", "ABIERTA"],
  PENDIENTE_AJUSTE: ["VALIDADA", "EN_DESCARGO"],
  VALIDADA: ["CERRADA", "PENDIENTE_AJUSTE"],
  CERRADA: ["ARCHIVADA"],
  ARCHIVADA: [],
});

function makeId(prefix = "nota") {
  if (globalThis.crypto?.randomUUID) return `${prefix}_${crypto.randomUUID()}`;
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function canViewAuditNotes(role = "") {
  return AUDIT_AUTHORIZED_ROLES.includes(String(role).toUpperCase());
}

export function canTransitionAuditStatus(current, next) {
  return (AUDIT_TRANSITIONS[current] || []).includes(next);
}

export function validateNoteInput(input = {}) {
  const errors = [];
  if (!input.workspace) errors.push("Falta workspace.");
  if (!input.periodo_contable) errors.push("Falta periodo_contable (ej. 2026-12).");
  if (!Object.values(NOTE_SCOPES).includes(input.alcance)) {
    errors.push("Alcance de nota inválido.");
  }
  const titulo = String(input.titulo || "").trim();
  if (!titulo || titulo.length > 150) {
    errors.push("El título es obligatorio y debe tener máximo 150 caracteres.");
  }

  if (input.alcance === NOTE_SCOPES.INTERNAL_AUDIT) {
    if (!AUDIT_SEVERITIES.includes(input.severidad_auditoria)) {
      errors.push("Auditoría interna requiere severidad válida.");
    }
    if (!input.responsable_id) errors.push("Auditoría interna requiere responsable_id.");
    if (!input.fecha_limite) errors.push("Auditoría interna requiere fecha_limite.");
  }
  return errors;
}

async function appendHistory({
  noteId,
  usuarioId,
  accion,
  comentario = "",
  snapshotAnterior = null,
}) {
  const entry = {
    id: makeId("hist"),
    nota_id: noteId,
    usuario_id: usuarioId || "sistema",
    accion,
    comentario,
    snapshot_anterior: snapshotAnterior,
    fecha_evento: new Date().toISOString(),
  };
  await putRecord("note_history", entry);
  return entry;
}

export async function createNote(
  input,
  { links = [], usuarioId = "usuario", initialStatus = null } = {}
) {
  const errors = validateNoteInput(input);
  if (errors.length) throw new Error(errors.join(" "));

  const now = new Date().toISOString();
  const isAudit = input.alcance === NOTE_SCOPES.INTERNAL_AUDIT;
  const defaultStatus = isAudit ? "ABIERTA" : "BORRADOR";
  const note = {
    id: makeId("nota"),
    empresa_id: input.empresa_id || input.workspace,
    workspace: input.workspace,
    periodo_contable: input.periodo_contable,
    alcance: input.alcance,
    categoria:
      input.categoria || (isAudit ? "HALLAZGO_CONTROL" : "POLITICA_CONTABLE"),
    codigo_interno:
      input.codigo_interno ||
      `${isAudit ? "AUD" : "EEFF"}-${Date.now().toString().slice(-6)}`,
    numero_nota_eeff: null,
    titulo: String(input.titulo).trim(),
    cuerpo_markdown: input.cuerpo_markdown || "",
    tabla_desglose_json: input.tabla_desglose_json || null,
    moneda_presentacion: input.moneda_presentacion || "VES",
    tasa_cambio_cierre: input.tasa_cambio_cierre ?? null,
    severidad_auditoria: isAudit ? input.severidad_auditoria : null,
    responsable_id: isAudit ? input.responsable_id : null,
    fecha_limite: isAudit ? input.fecha_limite : null,
    asiento_ajuste_id: input.asiento_ajuste_id || null,
    estado: initialStatus || input.estado_inicial || defaultStatus,
    creado_por: usuarioId,
    aprobado_por: null,
    creado_en: now,
    actualizado_en: now,
    updated_at: now,
    device_id: getDeviceId(),
    sync_status: "pending",
  };

  await putRecord("accounting_notes", note);

  for (let i = 0; i < links.length; i++) {
    const l = links[i];
    await putRecord("note_links", {
      id: makeId("lnk"),
      nota_id: note.id,
      entidad_tipo: l.entidad_tipo,
      entidad_id: String(l.entidad_id),
      orden_visualizacion: l.orden_visualizacion ?? i,
    });
  }

  await appendHistory({
    noteId: note.id,
    usuarioId,
    accion: "CREACION",
    comentario: `Nota creada (${note.alcance})`,
  });

  return note;
}

export async function updateNote(
  noteId,
  patch,
  { usuarioId = "usuario", periodClosed = false } = {}
) {
  if (periodClosed) {
    throw new Error(
      "Periodo cerrado: las notas están en modo lectura. Requiere reapertura auditada."
    );
  }

  const current = await getRecord("accounting_notes", noteId);
  if (!current) throw new Error("Nota no encontrada.");

  if (patch._delete === true) {
    return archiveNote(noteId, {
      usuarioId,
      comentario: "Archivada (borrado físico prohibido).",
      periodClosed,
    });
  }

  if (
    current.alcance === NOTE_SCOPES.INTERNAL_AUDIT &&
    patch.estado &&
    patch.estado !== current.estado
  ) {
    if (!canTransitionAuditStatus(current.estado, patch.estado)) {
      throw new Error(
        `Transición no permitida: ${current.estado} -> ${patch.estado}`
      );
    }
  }

  const {
    id: _ignoredId,
    alcance: _ignoredScope,
    creado_por: _ignoredCreator,
    creado_en: _ignoredCreatedAt,
    comentario_historial: _comment,
    ...safePatch
  } = patch || {};

  const snapshot = { ...current };
  const now = new Date().toISOString();
  const updated = {
    ...current,
    ...safePatch,
    id: current.id,
    alcance: current.alcance,
    creado_por: current.creado_por,
    creado_en: current.creado_en,
    actualizado_en: now,
    updated_at: now,
    device_id: getDeviceId(),
    sync_status: "pending",
    aprobado_por:
      safePatch.estado === "APROBADA_CIERRE" ? usuarioId : current.aprobado_por,
  };

  await putRecord("accounting_notes", updated);
  await appendHistory({
    noteId: current.id,
    usuarioId,
    accion:
      safePatch.estado && safePatch.estado !== current.estado
        ? "CAMBIO_ESTADO"
        : "EDICION_TEXTO",
    comentario: patch.comentario_historial || "Actualización de nota",
    snapshotAnterior: snapshot,
  });

  return updated;
}

export async function archiveNote(
  noteId,
  { usuarioId = "usuario", comentario = "Archivada", periodClosed = false } = {}
) {
  return updateNote(
    noteId,
    { estado: "ARCHIVADA", comentario_historial: comentario },
    { usuarioId, periodClosed }
  );
}

export function canClosePeriod(notes = [], { supervisorOverride = false } = {}) {
  const blockers = notes.filter(
    (n) =>
      n.alcance === NOTE_SCOPES.INTERNAL_AUDIT &&
      ["ALTO", "CRITICO"].includes(n.severidad_auditoria) &&
      ["ABIERTA", "PENDIENTE_AJUSTE"].includes(n.estado)
  );
  return {
    ok: blockers.length === 0 || supervisorOverride,
    requiresOverride: blockers.length > 0 && !supervisorOverride,
    blockers,
  };
}

export async function getNotesForWorkspacePeriod(workspace, periodoContable) {
  const byWs = await getByIndex("accounting_notes", "workspace", workspace);
  return (byWs || []).filter(
    (n) => !periodoContable || n.periodo_contable === periodoContable
  );
}

export async function getNoteLinks(noteId) {
  return getByIndex("note_links", "nota_id", noteId);
}

export async function getNoteHistory(noteId) {
  const items = await getByIndex("note_history", "nota_id", noteId);
  return items.sort((a, b) =>
    String(a.fecha_evento).localeCompare(String(b.fecha_evento))
  );
}

export async function rollForwardPeriodNotes({
  workspace,
  fromPeriod,
  toPeriod,
  usuarioId = "usuario",
}) {
  const byWs = await getByIndex("accounting_notes", "workspace", workspace);
  const sourceNotes = (byWs || []).filter(
    (n) =>
      n.periodo_contable === fromPeriod &&
      n.alcance === NOTE_SCOPES.FINANCIAL_DISCLOSURE &&
      n.estado !== "ARCHIVADA"
  );

  const cloned = [];
  for (const src of sourceNotes) {
    const links = await getNoteLinks(src.id);
    const note = await createNote(
      {
        ...src,
        periodo_contable: toPeriod,
        tabla_desglose_json: src.tabla_desglose_json
          ? { ...src.tabla_desglose_json, pendiente_actualizar: true }
          : null,
      },
      { links, usuarioId, initialStatus: "BORRADOR_PERIODO" }
    );
    cloned.push(note);
  }
  return cloned;
}

export function assignCorrelativeNoteNumbers(
  notes = [],
  linksOrOrderedIds = [],
  orderedEntityIds = null
) {
  const hasExplicitLinksParam = Array.isArray(orderedEntityIds);
  const links = hasExplicitLinksParam ? linksOrOrderedIds : [];
  const orderedIds = hasExplicitLinksParam
    ? orderedEntityIds
    : linksOrOrderedIds;

  const orderMap = new Map(
    (orderedIds || []).map((id, idx) => [String(id), idx])
  );
  const linksByNote = new Map();

  for (const l of links || []) {
    const arr = linksByNote.get(l.nota_id) || [];
    arr.push(l);
    linksByNote.set(l.nota_id, arr);
  }

  const approved = (notes || [])
    .filter(
      (n) =>
        n.alcance === NOTE_SCOPES.FINANCIAL_DISCLOSURE &&
        n.estado === "APROBADA_CIERRE"
    )
    .map((note) => {
      const noteLinks = linksByNote.get(note.id) || note.links || [];
      const minRank = noteLinks.reduce((min, l) => {
        const rank = orderMap.get(String(l.entidad_id));
        return rank !== undefined && rank < min ? rank : min;
      }, Number.POSITIVE_INFINITY);
      return { note, minRank };
    })
    .sort((a, b) => a.minRank - b.minRank);

  return approved.map((item, idx) => ({
    ...item.note,
    numero_nota_eeff: idx + 1,
  }));
}
