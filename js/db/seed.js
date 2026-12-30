// js/db/seed.js
// Catálogo semilla base para "Proyecto de Contabilidad" (Personal y Negocio)

export const SEED_ACCOUNTS = [
  // ================= NEGOCIO =================
  {
    id: "negocio_1.1.01",
    workspace: "negocio",
    codigo: "1.1.01",
    parent_id: null,
    nombre: "Caja",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Efectivo disponible en mano (billetes y monedas) para cobros y pagos menores.",
    activa: true
  },
  {
    id: "negocio_1.1.02",
    workspace: "negocio",
    codigo: "1.1.02",
    parent_id: null,
    nombre: "Bancos",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Saldos en cuentas corrientes o de ahorro; base para conciliaciones.",
    activa: true
  },
  {
    id: "negocio_1.1.03",
    workspace: "negocio",
    codigo: "1.1.03",
    parent_id: null,
    nombre: "Cuentas por cobrar",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Ventas o préstamos pendientes de cobro a clientes o terceros.",
    activa: true
  },
  {
    id: "negocio_1.2.01",
    workspace: "negocio",
    codigo: "1.2.01",
    parent_id: null,
    nombre: "Inventario / Mercancías",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Bienes destinados a la reventa o insumos productivos (si aplica en negocio).",
    activa: true
  },
  {
    id: "negocio_2.1.01",
    workspace: "negocio",
    codigo: "2.1.01",
    parent_id: null,
    nombre: "Cuentas por pagar",
    tipo: "PASIVO",
    naturaleza: "ACREEDORA",
    permite_movimientos: true,
    explicacion: "Obligaciones a corto plazo con proveedores o acreedores.",
    activa: true
  },
  {
    id: "negocio_2.1.02",
    workspace: "negocio",
    codigo: "2.1.02",
    parent_id: null,
    nombre: "Impuestos por pagar",
    tipo: "PASIVO",
    naturaleza: "ACREEDORA",
    permite_movimientos: true,
    explicacion: "Retenciones o tributos pendientes de liquidación.",
    activa: true
  },
  {
    id: "negocio_3.1.01",
    workspace: "negocio",
    codigo: "3.1.01",
    parent_id: null,
    nombre: "Capital / Patrimonio",
    tipo: "PATRIMONIO",
    naturaleza: "ACREEDORA",
    permite_movimientos: true,
    explicacion: "Aportes iniciales del propietario y capital acumulado.",
    activa: true
  },
  {
    id: "negocio_4.1.01",
    workspace: "negocio",
    codigo: "4.1.01",
    parent_id: null,
    nombre: "Ingresos por ventas / servicios",
    tipo: "INGRESO",
    naturaleza: "ACREEDORA",
    permite_movimientos: true,
    explicacion: "Facturación o entradas operativas principales del período.",
    activa: true
  },
  {
    id: "negocio_5.1.01",
    workspace: "negocio",
    codigo: "5.1.01",
    parent_id: null,
    nombre: "Costo de ventas",
    tipo: "GASTO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Costo directo de lo vendido o entregado.",
    activa: true
  },
  {
    id: "negocio_5.2.01",
    workspace: "negocio",
    codigo: "5.2.01",
    parent_id: null,
    nombre: "Gastos operativos / servicios",
    tipo: "GASTO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Alquiler, internet, electricidad, software y gastos recurrentes.",
    activa: true
  },
  {
    id: "negocio_5.2.02",
    workspace: "negocio",
    codigo: "5.2.02",
    parent_id: null,
    nombre: "Transporte y movilidad",
    tipo: "GASTO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Pasajes, combustible o envíos asociados a la operación.",
    activa: true
  },

  // ================= PERSONAL (control / puente recomendado) =================
  {
    id: "personal_1.1.01",
    workspace: "personal",
    codigo: "1.1.01",
    parent_id: null,
    nombre: "Caja",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Efectivo disponible en mano para gastos cotidianos.",
    activa: true
  },
  {
    id: "personal_1.1.02",
    workspace: "personal",
    codigo: "1.1.02",
    parent_id: null,
    nombre: "Bancos",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Cuentas bancarias personales para pagos y conciliación.",
    activa: true
  },
  {
    id: "personal_1.1.04",
    workspace: "personal",
    codigo: "1.1.04",
    parent_id: null,
    nombre: "Billeteras digitales",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Saldos en apps o billeteras electrónicas de uso personal.",
    activa: true
  },
  {
    id: "personal_3.2.01",
    workspace: "personal",
    codigo: "3.2.01",
    parent_id: null,
    nombre: "Retiros personales",
    tipo: "PATRIMONIO",
    naturaleza: "DEUDORA",
    permite_movimientos: true,
    explicacion: "Cuenta puente/control para separar extracciones personales del flujo del negocio.",
    activa: true
  }
];

export function buildSeedAccounts({ deviceId, nowIso = new Date().toISOString(), syncStatus = "pending" }) {
  return SEED_ACCOUNTS.map((acc) => ({
    ...acc,
    updated_at: nowIso,
    device_id: deviceId,
    sync_status: syncStatus
  }));
}
