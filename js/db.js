/* EnergíaPR — db.js
 * IndexedDB (utility_bills_db) holds the bills; localStorage mirrors them as a fallback for
 * browsers where IndexedDB is blocked. Everything here is async and is called from handlers
 * or from init, never from inside a registerView callback (CLAUDE.md §5).
 * Erase data = DB.clearAll(): it must cover every place that stores data (CLAUDE.md §7).
 * Every tab lets go of the database when another tab deletes it, so the delete isn't blocked,
 * and emits Bus 'db-deleted' so that tab can show the cleared state instead of keeping the old bills.
 */
'use strict';

const DB = {
  NAME: 'utility_bills_db',
  VERSION: 1,
  _db: null,
  _opening: null,     // the open in progress, shared so two calls at once don't open two connections
  _deleting: false,   // this tab's clearAll() is deleting: its own connections' versionchange isn't another tab's

  open() {
    if (DB._db) return Promise.resolve(DB._db);
    if (DB._opening) return DB._opening;
    const opening = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('no-indexeddb')); return; }
      let req;
      try { req = window.indexedDB.open(DB.NAME, DB.VERSION); } catch (e) { reject(e); return; }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('bills')) db.createObjectStore('bills', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'k' });
      };
      req.onsuccess = () => {
        const db = req.result;
        // Another tab is deleting (newVersion null) or upgrading the database: close, or it waits on this tab.
        db.onversionchange = e => {
          db.close();
          if (DB._db !== db) return;
          DB._db = null;
          if (e.newVersion === null && !DB._deleting) Bus.emit('db-deleted');
        };
        DB._db = db;
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    });
    // Forget it once settled, unless Erase data already dropped it and a newer open took its place.
    const done = () => { if (DB._opening === shared) DB._opening = null; };
    const shared = opening.then(db => { done(); return db; }, e => { done(); throw e; });
    DB._opening = shared;
    return shared;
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

  /** → { bills, source, salt, overrides }. IndexedDB first, localStorage mirror as fallback. */
  load() {
    const fromLs = () => ({ bills: lsGet('bills', []), source: lsGet('source', null), salt: lsGet('salt', null), overrides: lsGet('overrides', {}) });
    return DB._tx(['bills', 'meta'], 'readonly', tx => {
      const res = { bills: null, source: null, salt: null, overrides: {} };
      tx.objectStore('bills').getAll().onsuccess = e => { res.bills = e.target.result; };
      tx.objectStore('meta').get('source').onsuccess = e => { res.source = e.target.result ? e.target.result.v : null; };
      tx.objectStore('meta').get('salt').onsuccess = e => { res.salt = e.target.result ? e.target.result.v : null; };
      tx.objectStore('meta').get('overrides').onsuccess = e => { res.overrides = e.target.result && e.target.result.v ? e.target.result.v : {}; };
      return res;
    }).then(res => (res.bills && res.bills.length ? res : fromLs()))
      .catch(() => fromLs());
  },

  /**
   * Replaces the stored bills. salt is the account-key salt (js/bill-hash.js), null until an
   * account number has been seen. overrides: the user's edits by bill id (State.billOverrides), kept apart from the
   * bills as read. Resolves { ok, persisted } — persisted is false if neither store worked.
   */
  save(bills, source, salt, overrides) {
    const ov = overrides || {};
    const ls = lsSet('bills', bills) && lsSet('source', source) && lsSet('salt', salt || null) && lsSet('overrides', ov);
    return DB._tx(['bills', 'meta'], 'readwrite', tx => {
      const st = tx.objectStore('bills');
      st.clear();
      bills.forEach(b => st.put(b));
      tx.objectStore('meta').put({ k: 'source', v: source });
      tx.objectStore('meta').put({ k: 'salt', v: salt || null });
      tx.objectStore('meta').put({ k: 'overrides', v: ov });
    }).then(() => ({ ok: true, persisted: true }))
      .catch(() => ({ ok: ls, persisted: ls }));
  },

  /** Deletes the database and every utility-bills.* localStorage key. Resolves true once both are gone, false if
   * the database could not be deleted. A tab that doesn't let go (one still running an older EnergíaPR) blocks the
   * delete until it closes: onBlocked() is called then, and the promise waits for the delete to go through. */
  clearAll(onBlocked) {
    lsRemoveAll();
    if (DB._db) { DB._db.close(); DB._db = null; }
    DB._opening = null;   // an open still in progress gets the delete's versionchange and closes itself
    return new Promise(resolve => {
      let req;
      try { req = window.indexedDB && window.indexedDB.deleteDatabase(DB.NAME); } catch (e) { req = null; }
      if (!req) { resolve(true); return; }             // no IndexedDB here: the bills were only in localStorage
      DB._deleting = true;
      req.onblocked = () => { if (onBlocked) onBlocked(); };
      req.onerror = () => { DB._deleting = false; resolve(false); };
      // Again, in case a tab wrote a setting while the delete waited.
      req.onsuccess = () => { DB._deleting = false; lsRemoveAll(); resolve(true); };
    });
  }
};
