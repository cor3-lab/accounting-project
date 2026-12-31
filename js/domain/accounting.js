// js/domain/accounting.js
// Motor contable: partida doble en centavos, reversos y cálculo de saldos

import { getDeviceId } from "../config.js";
import { getByIndex, putRecord } from "../db/indexeddb.js";

export function toCents(amount) {
  const num = typeof amount === "number" ? amount : Number(String(amount).replace(",", "."));
  if (!Number.isFinite(num)) return NaN;
  return Math.round(num * 100);
}

export function formatCents(cents = 0) {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  const entero = Math.floor(abs / 100).toLocaleString("es-VE");
  const decimal = String(abs % 100).padStart(2, "0");
  return `${sign}${entero},${decimal}`;
}

export function validateJournalEntry({ workspace, fecha, descripcion, lines = [] }) {
  const errors = [];

  if (!workspace || !["personal", "negocio"].includes(workspace)) {
    errors.push("Espacio contable inválido.");
  }
  if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    errors.push("La fecha debe tener formato AAAA-MM-DD.");
  }
  if (!descripcion || descripcion.trim().length < 3) {
    errors.push("La descripción del asiento es obligatoria.");
  }
  if (!Array.isArray(lines) || lines.length < 2) {
    errors.push("Un asiento requiere al menos 2 líneas.");
  }

  let debeTotal = 0;
  let haberTotal = 0;

  for (const [idx, line] of lines.entries()) {
    const debe = Number.isInteger(line.debe_cents) ? line.debe_cents : toCents(line.debe ?? 0);
    const haber = Number.isInteger(line.haber_cents) ? line.haber_cents : toCents(line.haber ?? 0);

    if (!line.account_id) {
      errors.push(`Línea ${idx + 1}: selecciona una cuenta.`);
    }
    if (!Number.isInteger(debe) || !Number.isInteger(haber) || debe < 0 || haber < 0) {
      errors.push(`Línea ${idx + 1}: importes inválidos.`);
      continue;
    }
    if ((debe > 0 && haber > 0) || (debe === 0 && haber === 0)) {
      errors.push(`Línea ${idx + 1}: registra solo Debe o solo Haber (mayor que 0).`);
      continue;
    }

    debeTotal += debe;
    haberTotal += haber;
  }

  if (debeTotal === 0 || haberTotal === 0) {
    errors.push("El total del asiento no puede ser cero.");
  }
  if (debeTotal !== haberTotal) {
    errors.push(
      `Asiento descuadrado: Debe (${formatCents(debeTotal)}) ≠ Haber (${formatCents(haberTotal)}).`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    debe_cents: debeTotal,
    haber_cents: haberTotal
  };
}

export async function recordJournalEntry({ workspace, fecha, descripcion, referencia = "", lines = [] }) {
  const normalizedLines = lines.map((line) => ({
    account_id: line.account_id,
    codigo: line.codigo || "",
    nombre: line.nombre || "",
    debe_cents: Number.isInteger(line.debe_cents) ? line.debe_cents : toCents(line.debe ?? 0),
    haber_cents: Number.isInteger(line.haber_cents) ? line.haber_cents : toCents(line.haber ?? 0)
  }));

  const check = validateJournalEntry({ workspace, fecha, descripcion, lines: normalizedLines });
  if (!check.valid) {
    const err = new Error(check.errors.join(" "));
    err.validationErrors = check.errors;
    throw err;
  }

  const nowIso = new Date().toISOString();
  const entry = {
    id: crypto.randomUUID ? crypto.randomUUID() : `entry_${Date.now()}_${Math.random().toString(16).slice(2)}`,
    workspace,
    fecha,
    descripcion: descripcion.trim(),
    referencia: referencia.trim(),
    lines: normalizedLines,
    total_cents: check.debe_cents,
    reversal_of: null,
    reversed_by: null,
    created_at: nowIso,
    updated_at: nowIso,
    device_id: getDeviceId(),
    sync_status: "pending"
  };

  return putRecord("entries", entry);
}

export async function reverseJournalEntry(entryId, motivo = "Reverso contable") {
  const entries = await getByIndex("entries", "workspace", "negocio");
  const personalEntries = await getByIndex("entries", "workspace", "personal");
  const original = [...entries, ...personalEntries].find((e) => e.id === entryId);

  if (!original) throw new Error("Asiento original no encontrado.");
  if (original.reversed_by) throw new Error("Este asiento ya fue reversado.");

  const nowIso = new Date().toISOString();
  const reversalId = crypto.randomUUID ? crypto.randomUUID() : `rev_${Date.now()}`;

  const reversalEntry = {
    id: reversalId,
    workspace: original.workspace,
    fecha: nowIso.slice(0, 10),
    descripcion: `REVERSO: ${original.descripcion} (${motivo})`,
    referencia: original.id,
    lines: original.lines.map((line) => ({
      ...line,
      debe_cents: line.haber_cents,
      haber_cents: line.debe_cents
    })),
    total_cents: original.total_cents,
    reversal_of: original.id,
    reversed_by: null,
    created_at: nowIso,
    updated_at: nowIso,
    device_id: getDeviceId(),
    sync_status: "pending"
  };

  await putRecord("entries", reversalEntry);
  await putRecord("entries", {
    ...original,
    reversed_by: reversalId,
    updated_at: nowIso,
    device_id: getDeviceId(),
    sync_status: "pending"
  });

  return reversalEntry;
}

export function calculateTrialBalance(accounts = [], entries = []) {
  const map = new Map();
  const byCode = new Map();

  const inferNaturaleza = (tipo = "", codigo = "") => {
    const t = String(tipo).toUpperCase();
    if (t === "PASIVO" || t === "PATRIMONIO" || t === "INGRESO") return "ACREEDORA";
    if (t === "ACTIVO" || t === "GASTO" || t === "COSTO") return "DEUDORA";
    return String(codigo).startsWith("1") || String(codigo).startsWith("5")
      ? "DEUDORA"
      : "ACREEDORA";
  };

  for (const acc of accounts) {
    const row = {
      account_id: acc.id,
      codigo: acc.codigo,
      nombre: acc.nombre,
      tipo: acc.tipo || "",
      naturaleza: acc.naturaleza || inferNaturaleza(acc.tipo, acc.codigo),
      debe_cents: 0,
      haber_cents: 0,
      saldo_cents: 0
    };
    map.set(acc.id, row);
    if (acc.codigo) byCode.set(String(acc.codigo), row);
  }

  for (const entry of entries) {
    for (const line of entry.lines || []) {
      let row = map.get(line.account_id);

      if (!row && line.codigo) {
        row = byCode.get(String(line.codigo));
      }

      if (!row) {
        const key = line.account_id || line.codigo || `${entry.id}_${Math.random()}`;
        const codigo = line.codigo || "SIN-COD";
        row = {
          account_id: key,
          codigo,
          nombre: line.nombre || codigo,
          tipo: "",
          naturaleza: inferNaturaleza("", codigo),
          debe_cents: 0,
          haber_cents: 0,
          saldo_cents: 0
        };
        map.set(key, row);
        if (line.codigo) byCode.set(String(line.codigo), row);
      }

      row.debe_cents += line.debe_cents || 0;
      row.haber_cents += line.haber_cents || 0;
    }
  }

  const rows = Array.from(map.values())
    .map((row) => {
      const saldo_cents =
        row.naturaleza === "ACREEDORA"
          ? row.haber_cents - row.debe_cents
          : row.debe_cents - row.haber_cents;
      return { ...row, saldo_cents };
    })
    .sort((a, b) => a.codigo.localeCompare(b.codigo, undefined, { numeric: true }));

  const totals = rows.reduce(
    (acc, r) => {
      acc.debe_cents += r.debe_cents;
      acc.haber_cents += r.haber_cents;
      return acc;
    },
    { debe_cents: 0, haber_cents: 0 }
  );

  return {
    rows,
    totals,
    balanced: totals.debe_cents === totals.haber_cents
  };
}
