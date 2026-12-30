// js/db/indexeddb.js
// Apertura, migraciones, helpers CRUD y precarga única del catálogo semilla

import { DB_NAME, DB_VERSION, getDeviceId } from "../config.js";
import { buildSeedAccounts } from "./seed.js";

let dbInstance = null;

export function openLedgerDB() {
  if (dbInstance) return Promise.resolve(dbInstance);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains("accounts")) {
        const accountsStore = db.createObjectStore("accounts", { keyPath: "id" });
        accountsStore.createIndex("workspace", "workspace", { unique: false });
        accountsStore.createIndex("codigo", "codigo", { unique: false });
        accountsStore.createIndex("sync_status", "sync_status", { unique: false });
      }

      if (!db.objectStoreNames.contains("entries")) {
        const entriesStore = db.createObjectStore("entries", { keyPath: "id" });
        entriesStore.createIndex("workspace", "workspace", { unique: false });
        entriesStore.createIndex("sync_status", "sync_status", { unique: false });
      }

      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }
    };

    request.onsuccess = () => {
      dbInstance = request.result;
      dbInstance.onversionchange = () => {
        dbInstance.close();
        dbInstance = null;
      };
      dbInstance.onclose = () => {
        dbInstance = null;
      };
      resolve(dbInstance);
    };

    request.onerror = () => reject(request.error);
  });
}

export async function getAllRecords(storeName) {
  const db = await openLedgerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getByIndex(storeName, indexName, value) {
  const db = await openLedgerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const index = tx.objectStore(storeName).index(indexName);
    const req = index.getAll(value);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function putRecord(storeName, record) {
  const db = await openLedgerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error);
  });
}

export async function putMany(storeName, records = []) {
  const db = await openLedgerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    const store = tx.objectStore(storeName);

    for (const record of records) {
      store.put(record);
    }

    tx.oncomplete = () => resolve({ count: records.length });
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error(`Transacción abortada en ${storeName}`));
  });
}

export async function clearStore(storeName) {
  const db = await openLedgerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve({ cleared: true, storeName });
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error(`No se pudo limpiar ${storeName}`));
  });
}

export async function seedAccountsIfEmpty() {
  const db = await openLedgerDB();
  const deviceId = getDeviceId();
  const nowIso = new Date().toISOString();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(["accounts", "meta"], "readwrite");
    const accountsStore = tx.objectStore("accounts");
    const metaStore = tx.objectStore("meta");

    let result = { seeded: false, count: 0 };

    const countReq = accountsStore.count();

    countReq.onsuccess = () => {
      const total = countReq.result;

      if (total === 0) {
        const seedList = buildSeedAccounts({
          deviceId,
          nowIso,
          syncStatus: "pending"
        });

        for (const account of seedList) {
          accountsStore.put(account);
        }

        metaStore.put({
          key: "seed_initialized_at",
          value: nowIso,
          count: seedList.length
        });

        result = { seeded: true, count: seedList.length };
      } else {
        result = { seeded: false, count: total };
      }
    };

    countReq.onerror = () => reject(countReq.error);
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Transacción abortada en seedAccountsIfEmpty"));
  });
}
