// js/db/indexeddb.js
import { DB_NAME, DB_VERSION } from "../config.js";

export function openLedgerDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;

      if (!db.objectStoreNames.contains("accounts")) {
        const accStore = db.createObjectStore("accounts", { keyPath: "id" });
        accStore.createIndex("workspace", "workspace", { unique: false });
      }

      if (!db.objectStoreNames.contains("entries")) {
        const entryStore = db.createObjectStore("entries", { keyPath: "id" });
        entryStore.createIndex("workspace", "workspace", { unique: false });
        entryStore.createIndex("sync_status", "sync_status", { unique: false });
      }

      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }

      if (!db.objectStoreNames.contains("universal_accounts")) {
        const uStore = db.createObjectStore("universal_accounts", { keyPath: "codigo" });
        uStore.createIndex("tipo", "tipo", { unique: false });
      }

      if (!db.objectStoreNames.contains("account_versions")) {
        const vStore = db.createObjectStore("account_versions", { keyPath: "id" });
        vStore.createIndex("codigo", "codigo", { unique: false });
        vStore.createIndex("version", "version", { unique: false });
      }

      if (!db.objectStoreNames.contains("account_activations")) {
        const aStore = db.createObjectStore("account_activations", { keyPath: "id" });
        aStore.createIndex("workspace", "workspace", { unique: false });
        aStore.createIndex("codigo", "codigo", { unique: false });
      }

      if (!db.objectStoreNames.contains("accounting_notes")) {
        const notesStore = db.createObjectStore("accounting_notes", { keyPath: "id" });
        notesStore.createIndex("workspace", "workspace", { unique: false });
        notesStore.createIndex("periodo_contable", "periodo_contable", { unique: false });
        notesStore.createIndex("alcance", "alcance", { unique: false });
        notesStore.createIndex("estado", "estado", { unique: false });
        notesStore.createIndex("sync_status", "sync_status", { unique: false });
      }

      if (!db.objectStoreNames.contains("note_links")) {
        const linksStore = db.createObjectStore("note_links", { keyPath: "id" });
        linksStore.createIndex("nota_id", "nota_id", { unique: false });
        linksStore.createIndex("entidad", ["entidad_tipo", "entidad_id"], { unique: false });
      }

      if (!db.objectStoreNames.contains("note_history")) {
        const historyStore = db.createObjectStore("note_history", { keyPath: "id" });
        historyStore.createIndex("nota_id", "nota_id", { unique: false });
        historyStore.createIndex("fecha_evento", "fecha_evento", { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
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

export async function getRecord(storeName, key) {
  const db = await openLedgerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function getAllByIndex(storeName, indexName, value) {
  const db = await openLedgerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readonly");
    const idx = tx.objectStore(storeName).index(indexName);
    const req = idx.getAll(value);
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getByIndex(storeName, indexName, value) {
  if (value === undefined) {
    return getAllRecords(storeName);
  }
  return getAllByIndex(storeName, indexName, value);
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
