// js/config.js
export const DB_NAME = "CuentaMVP_DB";
export const DB_VERSION = 4;

export const WORKSPACES = ["personal", "negocio"];

export const ACCOUNT_TYPES = [
  "ACTIVO",
  "PASIVO",
  "PATRIMONIO",
  "INGRESO",
  "GASTO"
];

export const ACCOUNT_NATURES = ["DEUDORA", "ACREEDORA"];

export const NOTE_SCOPES = Object.freeze({
  INTERNAL_AUDIT: "AUDITORIA_INTERNA",
  FINANCIAL_DISCLOSURE: "REVELACION_EEFF"
});

export const NOTE_CATEGORIES = Object.freeze([
  "POLITICA_CONTABLE",
  "DESGLOSE_SALDO",
  "CONTINGENCIA",
  "HECHO_POSTERIOR",
  "HALLAZGO_CONTROL",
  "SOPORTE_FALTANTE",
  "RECLASIFICACION"
]);

export const AUDIT_SEVERITIES = Object.freeze([
  "BAJO",
  "MEDIO",
  "ALTO",
  "CRITICO"
]);

export const NOTE_STATUSES = Object.freeze([
  "BORRADOR",
  "BORRADOR_PERIODO",
  "ABIERTA",
  "EN_DESCARGO",
  "PENDIENTE_AJUSTE",
  "VALIDADA",
  "EN_REVISION",
  "APROBADA_CIERRE",
  "CERRADA",
  "ARCHIVADA"
]);

export const AUDIT_AUTHORIZED_ROLES = Object.freeze([
  "AUDITOR",
  "CONTADOR_JEFE",
  "ADMINISTRADOR"
]);

export function getDeviceId() {
  const key = "cuentamvp_device_id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `dev_${Date.now()}`;
    localStorage.setItem(key, id);
  }
  return id;
}
