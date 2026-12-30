// js/db/seed.js
export const SEED_ACCOUNTS = [
  { codigo: "1.1.01", nombre: "Efectivo y Caja", tipo: "ACTIVO", naturaleza: "DEUDORA", explicacion: "Billetes y monedas en mano o efectivo cobrado en caja." },
  { codigo: "1.1.02", nombre: "Bancos / Débito", tipo: "ACTIVO", naturaleza: "DEUDORA", explicacion: "Saldos disponibles en cuentas bancarias, ahorro o billeteras digitales." },
  { codigo: "1.1.03", nombre: "Cuentas por Cobrar", tipo: "ACTIVO", naturaleza: "DEUDORA", explicacion: "Préstamos por cobrar o ventas a crédito pendientes de cobro." },
  { codigo: "1.1.04", nombre: "Inventario / Mercancía", tipo: "ACTIVO", naturaleza: "DEUDORA", explicacion: "Productos listos para la venta o insumos en almacén." },
  { codigo: "2.1.01", nombre: "Cuentas por Pagar / Tarjetas", tipo: "PASIVO", naturaleza: "ACREEDORA", explicacion: "Deudas con proveedores, préstamos o consumos financiados con tarjeta." },
  { codigo: "2.1.02", nombre: "Impuestos por Pagar", tipo: "PASIVO", naturaleza: "ACREEDORA", explicacion: "Retenciones o tributos causados pendientes de liquidación." },
  { codigo: "3.1.01", nombre: "Capital / Patrimonio Neto", tipo: "PATRIMONIO", naturaleza: "ACREEDORA", explicacion: "Aportes iniciales, capital acumulado y diferencias de cierre." },
  { codigo: "3.1.02", nombre: "Retiros del Propietario", tipo: "PATRIMONIO", naturaleza: "DEUDORA", explicacion: "Extracciones de fondos del negocio hacia el ámbito personal." },
  { codigo: "4.1.01", nombre: "Ingresos Principales", tipo: "INGRESO", naturaleza: "ACREEDORA", explicacion: "Salarios, honorarios, ventas de productos o prestación de servicios." },
  { codigo: "4.1.02", nombre: "Otros Ingresos / Aportes", tipo: "INGRESO", naturaleza: "ACREEDORA", explicacion: "Reembolsos, rendimientos o entradas no operativas." },
  { codigo: "5.1.01", nombre: "Costo de Ventas / Vivienda", tipo: "GASTO", naturaleza: "DEUDORA", explicacion: "Costo directo de ventas o gastos base de vivienda y servicios." },
  { codigo: "5.1.02", nombre: "Alimentación y Operación", tipo: "GASTO", naturaleza: "DEUDORA", explicacion: "Mercado, comidas o gastos operativos recurrentes." },
  { codigo: "5.1.03", nombre: "Transporte, Salud y Marketing", tipo: "GASTO", naturaleza: "DEUDORA", explicacion: "Movilidad, salud, estudios, publicidad y comisiones." },
  { codigo: "5.1.04", nombre: "Ocio y Suscripciones", tipo: "GASTO", naturaleza: "DEUDORA", explicacion: "Entretenimiento, ropa no esencial y plataformas digitales." }
];

export function buildUniversalSeedAccounts() {
  const seen = new Map();
  for (const acc of SEED_ACCOUNTS) {
    const code = String(acc.codigo).trim();
    if (!seen.has(code)) {
      seen.set(code, { ...acc, codigo: code });
    }
  }
  return Array.from(seen.values());
}
