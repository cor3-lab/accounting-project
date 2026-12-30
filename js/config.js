// js/config.js
export const DB_NAME = "CuentaMVP_DB";
export const DB_VERSION = 3;

export const WORKSPACES = ["personal", "negocio"];

export const ACCOUNT_TYPES = [
  "ACTIVO",
  "PASIVO",
  "PATRIMONIO",
  "INGRESO",
  "GASTO"
];

export const ACCOUNT_NATURES = ["DEUDORA", "ACREEDORA"];

export function getDeviceId() {
  const key = "cuentamvp_device_id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID ? crypto.randomUUID() : `dev_${Date.now()}`;
    localStorage.setItem(key, id);
  }
  return id;
}
