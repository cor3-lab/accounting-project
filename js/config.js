// js/config.js
export const DB_NAME = "CuentaMVP_DB";
export const DB_VERSION = 5;

export const WORKSPACES = Object.freeze(["personal", "negocio"]);

export const ACCOUNT_TYPES = Object.freeze([
  "ACTIVO",
  "PASIVO",
  "PATRIMONIO",
  "INGRESO",
  "GASTO"
]);

export const ACCOUNT_NATURES = Object.freeze(["DEUDORA", "ACREEDORA"]);

// Hash SHA-256 de la palabra clave de edición protegida (validación en cliente)
export const EDIT_KEYWORD_SHA256 =
  "1382c53cfd1cda9156322469ece2f03dbfc0beab85893fc35ae9b359f98b3844";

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

const DEVICE_STORAGE_KEY = "cuentamvp_device_id";
let fallbackDeviceId = null;

function createDeviceId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `dev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function getDeviceId() {
  try {
    if (typeof localStorage !== "undefined") {
      const existing = localStorage.getItem(DEVICE_STORAGE_KEY);
      if (existing) return existing;
      const created = createDeviceId();
      localStorage.setItem(DEVICE_STORAGE_KEY, created);
      return created;
    }
  } catch {
    // Fallback si localStorage no está disponible o está bloqueado
  }

  if (!fallbackDeviceId) {
    fallbackDeviceId = createDeviceId();
  }
  return fallbackDeviceId;
}
