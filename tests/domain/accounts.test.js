// tests/domain/accounts.test.js
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryDb } from "../helpers/mockIndexedDb.js";
import {
  accountHasEntries,
  createAccount,
  setAccountActive,
  sortAndFilterAccounts,
  suggestChildCode,
  suggestNatureByType,
  updateAccount,
  validateAccountInput
} from "../../js/domain/accounts.js";

function makeDeps(db) {
  return {
    workspaces: ["personal", "negocio"],
    getDeviceId: () => "test-device-1",
    getByIndex: (store, index, value) => db.getByIndex(store, index, value),
    putRecord: (store, record) => db.putRecord(store, record),
    deleteRecordByKey: (store, key) => db.deleteRecord(store, key)
  };
}

function createSeedDb() {
  return createMemoryDb({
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
}

test("suggestNatureByType y suggestChildCode respetan formato y correlativo", () => {
  assert.equal(suggestNatureByType("ACTIVO"), "DEUDORA");
  assert.equal(suggestNatureByType("INGRESO"), "ACREEDORA");

  const nextCode = suggestChildCode(
    { workspace: "negocio", codigo: "1.1.01" },
    [{ workspace: "negocio", codigo: "1.1.01.01" }]
  );
  assert.equal(nextCode, "1.1.01.02");
});

test("validateAccountInput detecta duplicados en el mismo workspace", () => {
  const db = createSeedDb();
  const res = validateAccountInput(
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
  const db = createSeedDb();
  const deps = makeDeps(db);

  const created = await createAccount(
    {
      workspace: "personal",
      codigo: "1.1.01",
      nombre: "Efectivo",
      tipo: "ACTIVO",
      naturaleza: "DEUDORA",
      explicacion: "Billetera personal en efectivo"
    },
    deps
  );

  assert.equal(created.id, "personal_1.1.01");
  assert.equal(created.sync_status, "pending");
  assert.equal(created.device_id, "test-device-1");
});

test("accountHasEntries y updateAccount bloquean cambios inseguros con asientos", async () => {
  const db = createSeedDb();
  const deps = makeDeps(db);

  assert.equal(
    await accountHasEntries(
      { accountId: "negocio_1.1", codigo: "1.1", workspace: "negocio" },
      deps
    ),
    true
  );

  await assert.rejects(
    () => updateAccount("negocio_1.1", { codigo: "1.9" }, {}, deps),
    /no se puede cambiar su código/i
  );

  await assert.rejects(
    () => updateAccount("negocio_1.1", { naturaleza: "ACREEDORA" }, {}, deps),
    /no se puede cambiar su tipo o naturaleza/i
  );

  const updated = await updateAccount(
    "negocio_1.1",
    { naturaleza: "ACREEDORA" },
    { allowAccountingChange: true },
    deps
  );
  assert.equal(updated.naturaleza, "ACREEDORA");
});

test("updateAccount migra id y elimina el registro anterior sin asientos", async () => {
  const db = createSeedDb();
  const deps = makeDeps(db);

  await createAccount(
    {
      workspace: "personal",
      codigo: "1.1.01",
      nombre: "Efectivo",
      tipo: "ACTIVO",
      naturaleza: "DEUDORA",
      explicacion: "Billetera personal en efectivo"
    },
    deps
  );

  const moved = await updateAccount("personal_1.1.01", { codigo: "1.1.02" }, {}, deps);
  assert.equal(moved.id, "personal_1.1.02");
  assert.equal(await db.getRecord("accounts", "personal_1.1.01"), undefined);
  assert.ok(await db.getRecord("accounts", "personal_1.1.02"));
});

test("setAccountActive y sortAndFilterAccounts filtran y ordenan numéricamente", async () => {
  const db = createSeedDb();
  const deps = makeDeps(db);

  await createAccount(
    {
      workspace: "personal",
      codigo: "1.1.01",
      nombre: "Efectivo",
      tipo: "ACTIVO",
      naturaleza: "DEUDORA",
      explicacion: "Billetera personal en efectivo"
    },
    deps
  );

  await setAccountActive("personal_1.1.01", false, deps);
  const activeOnly = sortAndFilterAccounts(db.dump("accounts"), { onlyActive: true });
  assert.equal(activeOnly.some((a) => a.id === "personal_1.1.01"), false);

  const sorted = sortAndFilterAccounts([
    { codigo: "1.10", nombre: "Diez", tipo: "ACTIVO", activa: true },
    { codigo: "1.2", nombre: "Dos", tipo: "ACTIVO", activa: true },
    { codigo: "1.1.2", nombre: "Uno Uno Dos", tipo: "ACTIVO", activa: true }
  ]);
  assert.deepEqual(
    sorted.map((a) => a.codigo),
    ["1.1.2", "1.2", "1.10"]
  );
});
