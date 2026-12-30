// js/domain/transfers.js
// Transferencias entre perfiles (workspaces) con partida doble y reversos auditables

import { putRecord, getAllByIndex } from "../db/indexeddb.js";
import { getDeviceId } from "../config.js";

function makeId(prefix = "tr") {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function assertBalancedEntry(lines) {
  let debe = 0;
  let haber = 0;

  for (const l of lines) {
    const d = Number(l.debe_cents || 0);
    const h = Number(l.haber_cents || 0);
    if (!Number.isInteger(d) || !Number.isInteger(h) || d < 0 || h < 0) {
      throw new Error("Los importes deben ser enteros en centavos (>= 0).");
    }
    if ((d > 0 && h > 0) || (d === 0 && h === 0)) {
      throw new Error("Cada línea debe tener solo Debe o solo Haber.");
    }
    debe += d;
    haber += h;
  }

  if (debe <= 0 || debe !== haber) {
    throw new Error("El asiento no cumple partida doble (Debe debe igualar a Haber).");
  }
  return debe;
}

export async function createCrossProfileTransfer({
  fromWorkspace,
  toWorkspace,
  fromAccountId,
  fromClearingAccountId,
  toAccountId,
  toClearingAccountId,
  amountCents,
  fecha,
  descripcion,
  allowCrossProfile = true
}) {
  if (!allowCrossProfile) {
    throw new Error("Las transferencias entre perfiles están deshabilitadas en este proyecto.");
  }
  if (!fromWorkspace || !toWorkspace || fromWorkspace === toWorkspace) {
    throw new Error("Selecciona dos perfiles distintos para la transferencia.");
  }

  const amount = Number(amountCents);
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error("El monto de la transferencia debe ser un entero mayor que 0.");
  }

  const now = new Date().toISOString();
  const deviceId = getDeviceId();
  const transferGroupId = makeId("grp");

  const outboundLines = [
    { account_id: fromClearingAccountId, debe_cents: amount, haber_cents: 0 },
    { account_id: fromAccountId, debe_cents: 0, haber_cents: amount }
  ];

  const inboundLines = [
    { account_id: toAccountId, debe_cents: amount, haber_cents: 0 },
    { account_id: toClearingAccountId, debe_cents: 0, haber_cents: amount }
  ];

  const outboundTotal = assertBalancedEntry(outboundLines);
  const inboundTotal = assertBalancedEntry(inboundLines);

  const outboundEntry = {
    id: makeId("ent"),
    workspace: fromWorkspace,
    fecha,
    descripcion: descripcion || `Transferencia saliente hacia ${toWorkspace}`,
    lines: outboundLines,
    total_cents: outboundTotal,
    entry_type: "transfer_out",
    transfer_group_id: transferGroupId,
    counterparty_workspace: toWorkspace,
    reversal_of: null,
    reversed_by: null,
    device_id: deviceId,
    updated_at: now,
    sync_status: "pending"
  };

  const inboundEntry = {
    id: makeId("ent"),
    workspace: toWorkspace,
    fecha,
    descripcion: descripcion || `Transferencia entrante desde ${fromWorkspace}`,
    lines: inboundLines,
    total_cents: inboundTotal,
    entry_type: "transfer_in",
    transfer_group_id: transferGroupId,
    counterparty_workspace: fromWorkspace,
    reversal_of: null,
    reversed_by: null,
    device_id: deviceId,
    updated_at: now,
    sync_status: "pending"
  };

  await putRecord("entries", outboundEntry);
  await putRecord("entries", inboundEntry);

  return { transferGroupId, outboundEntry, inboundEntry };
}

export async function reverseCrossProfileTransfer(transferGroupId, fecha = null) {
  const entries = await getAllByIndex("entries", "transfer_group_id", transferGroupId);
  if (!entries || entries.length < 2) {
    throw new Error("No se encontraron ambos asientos de la transferencia para reversar.");
  }

  const now = new Date().toISOString();
  const deviceId = getDeviceId();
  const reversals = [];

  for (const original of entries) {
    if (original.reversed_by) continue;

    const reversedLines = original.lines.map((l) => ({
      account_id: l.account_id,
      debe_cents: l.haber_cents,
      haber_cents: l.debe_cents
    }));

    const reversalId = makeId("rev");
    const reversalEntry = {
      id: reversalId,
      workspace: original.workspace,
      fecha: fecha || new Date().toISOString().slice(0, 10),
      descripcion: `REVERSO: ${original.descripcion}`,
      lines: reversedLines,
      total_cents: original.total_cents,
      entry_type: "transfer_reversal",
      transfer_group_id: original.transfer_group_id,
      counterparty_workspace: original.counterparty_workspace,
      reversal_of: original.id,
      reversed_by: null,
      device_id: deviceId,
      updated_at: now,
      sync_status: "pending"
    };

    await putRecord("entries", reversalEntry);
    await putRecord("entries", {
      ...original,
      reversed_by: reversalId,
      updated_at: now,
      sync_status: "pending"
    });

    reversals.push(reversalEntry);
  }

  return reversals;
}
