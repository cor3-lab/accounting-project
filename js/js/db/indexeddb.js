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

export async function seedAccountsIfEmpty() {
  const db = await openLedgerDB();
  const deviceId = getDeviceId();
  const nowIso = new Date().toISOString();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(["accounts", "meta"], "readwrite");
    const accountsStore = tx.objectStore("accounts");
    const metaStore = tx.objectStore("meta");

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

        resolve({ seeded: true, count: seedList.length });
      } else {
        resolve({ seeded: false, count: total });
      }
    };

    countReq.onerror = () => reject(countReq.error);
    tx.onerror = () => reject(tx.error);
  });
}
