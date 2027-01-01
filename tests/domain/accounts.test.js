// tests/domain/accounts.test.js
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { createMemoryDb } from "../helpers/mockIndexedDb.js";

const db = createMemoryDb({
  accounts: [
    {
      id: "negocio_1.1",
      workspace: "negocio",
      codigo: "1.1",
      nombre: "Activo corriente",
      tipo: "ACTIVO",
      naturaleza: "DEUDORA",
      permite_movimientos: false,
      explicacion: "Agrupador de cuentas corrientes",
      activa: true
    }
  ],
  entries: [
    {
      id: "asiento-1",
      workspace: "negocio",
      lines: [{ account_id: "negocio_1.1", codigo: "1.1", debe: 1000, haber: 0 }]
    }
  ]
});

await mock.module("../../js/config.js", {
  namedExports: {
    WORKSPACES: ["personal", "negocio"],
    ACCOUNT_TYPES: ["ACTIVO", "PASIVO", "PATRIMONIO", "INGRESO", "GASTO"],
    ACCOUNT_NATURES: ["DEUDORA", "ACREEDORA"],
    getDeviceId: () => "test-device-1"
  }
});

await mock.module("../../js/db/indexeddb.js", {
  namedExports: {
    getByIndex: (store, index, value) => db.getByIndex(store, index, value),
    putRecord: (store, record) => db.putRecord(store, record),
    openLedgerDB: async () => ({
      transaction: (storeName) => {
        let keyToDelete = null;
        const tx = {
          objectStore: () => ({
            delete: (key) => {
              keyToDelete = key;
            }
          }),
          oncomplete: null,
          onerror: null
        };
        queueMicrotask(async () => {
          await db.deleteRecord(storeName, keyToDelete);
          tx.oncomplete?.();
        });
        return tx;
      }
    })
  }
});

const accountsDomain = await import("../../js/domain/accounts.js");

test("suggestNatureByType y suggestChildCode respetan formato y correlativo", () => {
  assert.equal(accountsDomain.suggestNatureByType("ACTIVO"), "DEUDORA");
  assert.equal(accountsDomain.suggestNatureByType("INGRESO"), "ACREEDORA");

  const nextCode = accountsDomain.suggestChildCode(
    { workspace: "negocio", codigo: "1.1.01" },
    [{ workspace: "negocio", codigo: "1.1.01.01" }]
  );
  assert.equal(nextCode, "1.1.01.02");
});

test("validateAccountInput detecta duplicados en el mismo workspace", () => {
  const res = accountsDomain.validateAccountInput(
    {
      workspace: "negocio",
      codigo: "1.1",
      nombre: "Caja duplicada",
      tipo: "ACTIVO",
      naturaleza: "DEUDORA",
      explicacion: "Cuenta de prueba"
    },
    db.dump("accounts")
  );
  assert.equal(res.valid, false);
});

test("createAccount crea registro con sync_status pending y device_id", async () => {
  const created = await accountsDomain.createAccount({
    workspace: "personal",
    codigo: "1.1.01",
    nombre: "Efectivo",
    tipo: "ACTIVO",
    naturaleza: "DEUDORA",
    explicacion: "Billetera personal en efectivo"
  });

  assert.equal(created.id, "personal_1.1.01");
  assert.equal(created.sync_status, "pending");
  assert.equal(created.device_id, "test-device-1");
});

test("updateAccount bloquea cambio de código si la cuenta tiene asientos", async () => {
  await assert.rejects(
    () => accountsDomain.updateAccount("negocio_1.1", { codigo: "1.9" }),
    /no se puede cambiar su código/i
  );
});

test("updateAccount exige allowAccountingChange para cambiar naturaleza con asientos", async () => {
  await assert.rejects(
    () => accountsDomain.updateAccount("negocio_1.1", { naturaleza: "ACREEDORA" }),
    /no se puede cambiar su tipo o naturaleza/i
  );

  const updated = await accountsDomain.updateAccount(
    "negocio_1.1",
    { naturaleza: "ACREEDORA" },
    { allowAccountingChange: true }
  );
  assert.equal(updated.naturaleza, "ACREEDORA");
});

test("updateAccount migra id y elimina el registro anterior cuando no hay asientos", async () => {
  const moved = await accountsDomain.updateAccount("personal_1.1.01", {
    codigo: "1.1.02"
  });

  assert.equal(moved.id, "personal_1.1.02");
  assert.equal(await db.getRecord("accounts", "personal_1.1.01"), undefined);
  assert.ok(await db.getRecord("accounts", "personal_1.1.02"));
});

test("setAccountActive y sortAndFilterAccounts filtran y ordenan numéricamente", async () => {
  await accountsDomain.setAccountActive("personal_1.1.02", false);
  const activeOnly = accountsDomain.sortAndFilterAccounts(db.dump("accounts"), {
    onlyActive: true
  });
  assert.equal(activeOnly.some((a) => a.id === "personal_1.1.02"), false);
});
