// js/db/indexeddb.js
import { DB_NAME, DB_VERSION } from "../config.js";

function ensureIndex(store, indexName, keyPath, options = { unique: false }) {
  if (!store.indexNames.contains(indexName)) {
    store.createIndex(indexName, keyPath, options);
  }
}

export function openLedgerDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onblocked = () => {
      reject(new Error("La base de datos está bloqueada por otra pestaña abierta."));
    };

    req.onupgradeneeded = () => {
      const db = req.result;

      if (!db.objectStoreNames.contains("accounts")) {
        const accStore = db.createObjectStore("accounts", { keyPath: "id" });
        ensureIndex(accStore, "workspace", "workspace");
      } else {
        const accStore = req.transaction.objectStore("accounts");
        ensureIndex(accStore, "workspace", "workspace");
      }

      if (!db.objectStoreNames.contains("entries")) {
        const entryStore = db.createObjectStore("entries", { keyPath: "id" });
        ensureIndex(entryStore, "workspace", "workspace");
        ensureIndex(entryStore, "sync_status", "sync_status");
      } else {
        const entryStore = req.transaction.objectStore("entries");
        ensureIndex(entryStore, "workspace", "workspace");
        ensureIndex(entryStore, "sync_status", "sync_status");
      }

      if (!db.objectStoreNames.contains("meta")) {
        db.createObjectStore("meta", { keyPath: "key" });
      }

      if (!db.objectStoreNames.contains("universal_accounts")) {
        const uStore = db.createObjectStore("universal_accounts", { keyPath: "codigo" });
        ensureIndex(uStore, "tipo", "tipo");
      } else {
        const uStore = req.transaction.objectStore("universal_accounts");
        ensureIndex(uStore, "tipo", "tipo");
      }

      if (!db.objectStoreNames.contains("account_versions")) {
        const vStore = db.createObjectStore("account_versions", { keyPath: "id" });
        ensureIndex(vStore, "codigo", "codigo");
        ensureIndex(vStore, "version", "version");
      } else {
        const vStore = req.transaction.objectStore("account_versions");
        ensureIndex(vStore, "codigo", "codigo");
        ensureIndex(vStore, "version", "version");
      }

      if (!db.objectStoreNames.contains("account_activations")) {
        const aStore = db.createObjectStore("account_activations", { keyPath: "id" });
        ensureIndex(aStore, "workspace", "workspace");
        ensureIndex(aStore, "codigo", "codigo");
      } else {
        const aStore = req.transaction.objectStore("account_activations");
        ensureIndex(aStore, "workspace", "workspace");
        ensureIndex(aStore, "codigo", "codigo");
      }

      if (!db.objectStoreNames.contains("accounting_notes")) {
        const notesStore = db.createObjectStore("accounting_notes", { keyPath: "id" });
        ensureIndex(notesStore, "workspace", "workspace");
        ensureIndex(notesStore, "periodo_contable", "periodo_contable");
        ensureIndex(notesStore, "alcance", "alcance");
        ensureIndex(notesStore, "estado", "estado");
        ensureIndex(notesStore, "severidad_auditoria", "severidad_auditoria");
        ensureIndex(notesStore, "sync_status", "sync_status");
      } else {
        const notesStore = req.transaction.objectStore("accounting_notes");
        ensureIndex(notesStore, "workspace", "workspace");
        ensureIndex(notesStore, "periodo_contable", "periodo_contable");
        ensureIndex(notesStore, "alcance", "alcance");
        ensureIndex(notesStore, "estado", "estado");
        ensureIndex(notesStore, "severidad_auditoria", "severidad_auditoria");
        ensureIndex(notesStore, "sync_status", "sync_status");
      }

      if (!db.objectStoreNames.contains("note_links")) {
        const linksStore = db.createObjectStore("note_links", { keyPath: "id" });
        ensureIndex(linksStore, "nota_id", "nota_id");
        ensureIndex(linksStore, "entidad", ["entidad_tipo", "entidad_id"]);
      } else {
        const linksStore = req.transaction.objectStore("note_links");
        ensureIndex(linksStore, "nota_id", "nota_id");
        ensureIndex(linksStore, "entidad", ["entidad_tipo", "entidad_id"]);
      }

      if (!db.objectStoreNames.contains("note_history")) {
        const historyStore = db.createObjectStore("note_history", { keyPath: "id" });
        ensureIndex(historyStore, "nota_id", "nota_id");
        ensureIndex(historyStore, "fecha_evento", "fecha_evento");
      } else {
        const historyStore = req.transaction.objectStore("note_history");
        ensureIndex(historyStore, "nota_id", "nota_id");
        ensureIndex(historyStore, "fecha_evento", "fecha_evento");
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
    tx.onabort = () => reject(tx.error || new Error("Transacción abortada en putRecord."));
  });
}

export async function deleteRecord(storeName, key) {
  const db = await openLedgerDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, "readwrite");
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Transacción abortada en deleteRecord."));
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
