// tests/domain/notes.test.js
import test from "node:test";
import assert from "node:assert/strict";
import {
  NOTE_SCOPES,
  canTransitionAuditStatus,
  canClosePeriod,
  assignCorrelativeNoteNumbers
} from "../../js/domain/notes.js";

test("transiciones de auditoría interna respetan el ciclo de vida", () => {
  assert.equal(canTransitionAuditStatus("ABIERTA", "EN_DESCARGO"), true);
  assert.equal(canTransitionAuditStatus("ABIERTA", "VALIDADA"), false);
  assert.equal(canTransitionAuditStatus("ARCHIVADA", "ABIERTA"), false);
});

test("canClosePeriod bloquea notas AUDITORIA_INTERNA ALTO/CRITICO abiertas o pendientes", () => {
  const res = canClosePeriod([
    {
      id: "n-1",
      alcance: NOTE_SCOPES.INTERNAL_AUDIT,
      severidad_auditoria: "ALTO",
      estado: "ABIERTA"
    },
    {
      id: "n-2",
      alcance: NOTE_SCOPES.INTERNAL_AUDIT,
      severidad_auditoria: "MEDIO",
      estado: "ABIERTA"
    },
    {
      id: "n-3",
      alcance: NOTE_SCOPES.FINANCIAL_DISCLOSURE,
      estado: "BORRADOR_PERIODO"
    }
  ]);

  assert.equal(res.ok, false);
  assert.deepEqual(res.blockers.map((b) => b.id), ["n-1"]);
});

test("assignCorrelativeNoteNumbers numera solo REVELACION_EEFF aprobadas según orden de EEFF", () => {
  const orderedIds = ["cta-caja", "cta-cxc", "cta-inv"];
  const notes = [
    {
      id: "nota-inv",
      alcance: NOTE_SCOPES.FINANCIAL_DISCLOSURE,
      estado: "APROBADA_CIERRE",
      links: [{ entidad_tipo: "CUENTA_CONTABLE", entidad_id: "cta-inv" }]
    },
    {
      id: "nota-caja",
      alcance: NOTE_SCOPES.FINANCIAL_DISCLOSURE,
      estado: "APROBADA_CIERRE",
      links: [{ entidad_tipo: "CUENTA_CONTABLE", entidad_id: "cta-caja" }]
    },
    {
      id: "nota-aud",
      alcance: NOTE_SCOPES.INTERNAL_AUDIT,
      estado: "APROBADA_CIERRE",
      links: [{ entidad_tipo: "CUENTA_CONTABLE", entidad_id: "cta-cxc" }]
    },
    {
      id: "nota-borrador",
      alcance: NOTE_SCOPES.FINANCIAL_DISCLOSURE,
      estado: "BORRADOR_PERIODO",
      links: [{ entidad_tipo: "CUENTA_CONTABLE", entidad_id: "cta-cxc" }]
    }
  ];

  const numbered = assignCorrelativeNoteNumbers(notes, orderedIds);
  assert.equal(numbered.length, 2);
  assert.equal(numbered[0].id, "nota-caja");
  assert.equal(numbered[0].numero_nota_eeff, 1);
  assert.equal(numbered[1].id, "nota-inv");
  assert.equal(numbered[1].numero_nota_eeff, 2);
});
