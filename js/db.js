/* EnergíaPR — db.js
 * IndexedDB (utility_bills_db) holds the bills; localStorage mirrors them as a fallback for
 * browsers where IndexedDB is blocked. Everything here is async and is called from handlers
 * or from init, never from inside a registerView callback (CLAUDE.md §5).
 * Clear everything = DB.clearAll(): it must cover every place that stores data (CLAUDE.md §7).
 */
'use strict';

const DB = {
  NAME: 'utility_bills_db',
  VERSION: 1,
  _db: null,

  open() {
    if (DB._db) return Promise.resolve(DB._db);
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('no-indexeddb')); return; }
      let req;
      try { req = window.indexedDB.open(DB.NAME, DB.VERSION); } catch (e) { reject(e); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('bills')) db.createObjectStore('bills', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' });
      };
      req.onsuccess = () => { DB._db = req.result; resolve(DB._db); };
      req.onerror = () => reject(req.error);
    });
  },

  _tx(stores, mode, fn) {
    return DB.open().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      const out = fn(tx);
      tx.oncomplete = () => resolve(out && out.result !== undefined ? out.result : out);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    }));
  },

  /** → { bills, source }. IndexedDB first, localStorage mirror as fallback. */
  load() {
    const fromLs = () => ({ bills: lsGet('bills', []), source: lsGet('source', null) });
    return DB._tx(['bills', 'meta'], 'readonly', tx => {
      const res = { bills: null, source: null };
      tx.objectStore('bills').getAll().onsuccess = e => { res.bills = e.target.result; };
      tx.objectStore('meta').get('source').onsuccess = e => { res.source = e.target.result ? e.target.result.v : null; };
      return res;
    }).then(res => (res.bills && res.bills.length ? res : fromLs()))
      .catch(() => fromLs());
  },

  /** Replaces the stored bills. Resolves { ok, persisted } — persisted is false if neither store worked. */
  save(bills, source) {
    const ls = lsSet('bills', bills) && lsSet('source', source);
    return DB._tx(['bills', 'meta'], 'readwrite', tx => {
      const st = tx.objectStore('bills');
      st.clear();
      bills.forEach(b => st.put(b));
      tx.objectStore('meta').put({ k: 'source', v: source });
    }).then(() => ({ ok: true, persisted: true }))
      .catch(() => ({ ok: ls, persisted: ls }));
  },

  /** Deletes the database and every utility-bills.* localStorage key. */
  clearAll() {
    lsRemoveAll();
    if (DB._db) { DB._db.close(); DB._db = null; }
    return new Promise(resolve => {
      if (!window.indexedDB) { resolve(); return; }
      const req = window.indexedDB.deleteDatabase(DB.NAME);
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    });
  }
};
