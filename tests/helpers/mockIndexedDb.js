// tests/helpers/mockIndexedDb.js
export function createMemoryDb(initial = {}) {
  const stores = new Map();

  for (const [storeName, rows] of Object.entries(initial)) {
    stores.set(storeName, new Map(rows.map((r) => [r.id, structuredClone(r)])));
  }

  const getStore = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    return stores.get(name);
  };

  return {
    async getAllRecords(storeName) {
      return [...getStore(storeName).values()].map((r) => structuredClone(r));
    },
    async getRecord(storeName, id) {
      const row = getStore(storeName).get(id);
      return row ? structuredClone(row) : undefined;
    },
    async putRecord(storeName, record) {
      getStore(storeName).set(record.id, structuredClone(record));
      return record;
    },
    async deleteRecord(storeName, key) {
      getStore(storeName).delete(key);
    },
    async getByIndex(storeName, indexName, value) {
      const rows = [...getStore(storeName).values()];
      return rows
        .filter((r) => r && r[indexName] === value)
        .map((r) => structuredClone(r));
    },
    dump(storeName) {
      return [...getStore(storeName).values()];
    }
  };
}
