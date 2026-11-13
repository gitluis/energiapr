/* EnergíaPR — fingerprint.js
 * Tells bills apart without keeping anything that identifies the customer (DESIGN.md §3.3, §4).
 *
 *   account key          PBKDF2-SHA-256 of the full account number with a random per-browser salt.
 *                        Worked out in memory at import; the number itself is never stored.
 *   fingerprint.id       SHA-256 of utility profile + account key + period start + period end:
 *                        "is this the same bill?"
 *   fingerprint.content  SHA-256 of kWh + this period's charges + reading type:
 *                        "is it the same version of that bill?"
 *
 * The account key is a pseudonym, not anonymous data: with the salt, someone could still try
 * every possible account number. The slow key derivation makes that expensive, and both the key
 * and the salt stay in this browser (they are left out of exports).
 *
 * No DOM, no State: every function takes its inputs, so tools/check_fingerprint.js runs it in Node.
 */
'use strict';

const Fingerprint = {
  V: 2,        // fingerprint version: raising it re-stamps every stored bill on the next visit (needsIntake, js/init.js)
  KEY_V: 1,    // account-key version: raising it changes every key, so the same account would look like another one
  KDF_ITERATIONS: 200000,
  MIN_ACCOUNT_CHARS: 6,   // anything shorter (a last-4, say) is too guessable to be worth keying

  /* Fields that survive intake. Everything else under account / meter is dropped, so a new
   * identifying field can never be stored by accident. */
  ACCOUNT_KEEP: ['tariff', 'tariffLabel', 'cycle'],
  METER_KEEP: ['prev', 'curr', 'constant', 'readingType', 'marker'],   // marker: the printed L/E letter
  SOURCE_DROP: ['file'],                                    // a file name can carry an account number
  TOP_DROP: ['customer', 'customerName', 'name', 'address', 'serviceAddress', 'mailingAddress'],

  /* ---------- SHA-256 (hex) ----------
   * Plain JavaScript rather than crypto.subtle so fingerprints are synchronous and also work where
   * the browser withholds Web Crypto (a page served over plain http). It only ever hashes values
   * that are not secret; the account number goes through accountKey() below.
   * Checked against Node's crypto in tools/check_fingerprint.js.
   */
  _consts: null,
  _init() {
    if (Fingerprint._consts) return Fingerprint._consts;
    const K = [], H = [];
    const frac = x => ((x - Math.floor(x)) * 4294967296) | 0;
    for (let n = 2; K.length < 64; n++) {
      let prime = true;
      for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
      if (!prime) continue;
      if (H.length < 8) H.push(frac(Math.sqrt(n)));
      K.push(frac(Math.cbrt(n)));
    }
    return (Fingerprint._consts = { K, H });
  },

  sha256(str) {
    const { K, H } = Fingerprint._init();
    const bytes = new TextEncoder().encode(String(str));
    const len = bytes.length;
    const total = ((len + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(total);
    m.set(bytes);
    m[len] = 0x80;
    const dv = new DataView(m.buffer);
    dv.setUint32(total - 8, Math.floor(len / 536870912));
    dv.setUint32(total - 4, (len << 3) >>> 0);
    const h = H.slice();
    const w = new Int32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < total; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getInt32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const a = w[i - 15], b = w[i - 2];
        const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3);
        const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
      for (let i = 0; i < 64; i++) {
        const t1 = (k + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
      h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + k) | 0;
    }
    return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  },

  _hex(buf) { return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join(''); },
  _crypto() { return typeof globalThis !== 'undefined' && globalThis.crypto ? globalThis.crypto : null; },

  /* ---------- Account key ---------- */
  /** True when the browser can derive an account key (Web Crypto: https, localhost or a local file). */
  canKey() { const c = Fingerprint._crypto(); return !!(c && c.subtle && c.getRandomValues); },

  /** A new random salt (hex). One per browser, created the first time an account number is seen. */
  newSalt() {
    const c = Fingerprint._crypto();
    return Fingerprint._hex(c.getRandomValues(new Uint8Array(16)).buffer);
  },

  /** "0123-456 789" and "0123456789" are the same account. */
  normAccount(number) { return String(number == null ? '' : number).toUpperCase().replace(/[^0-9A-Z]/g, ''); },

  /**
   * → Promise<hex | null>. null when there is no usable account number or no Web Crypto;
   * the bill is then treated as belonging to the account already in the workspace.
   */
  accountKey(number, salt) {
    const acct = Fingerprint.normAccount(number);
    if (acct.length < Fingerprint.MIN_ACCOUNT_CHARS || !salt || !Fingerprint.canKey()) return Promise.resolve(null);
    const subtle = Fingerprint._crypto().subtle;
    const enc = new TextEncoder();
    return subtle.importKey('raw', enc.encode(acct), 'PBKDF2', false, ['deriveBits'])
      .then(key => subtle.deriveBits({
        name: 'PBKDF2', hash: 'SHA-256', iterations: Fingerprint.KDF_ITERATIONS,
        salt: enc.encode('utility-bills|account|v' + Fingerprint.KEY_V + '|' + salt)
      }, key, 256))
      .then(Fingerprint._hex)
      .catch(() => null);
  },

  /* ---------- Normalisation ---------- */
  _date(iso) { return String(iso == null ? '' : iso).trim().slice(0, 10); },
  _cents(x) { const s = x < 0 ? -1 : 1; return s * Math.round(Math.abs(+x) * 100 + 1e-6); },
  _kwh(x) { return Math.round(+x * 1000) / 1000; },
  _rate(x) { return Math.round(+x * 1e8) / 1e8; },

  /* ---------- Fingerprints ---------- */
  billId(profileId, accountKey, start, end) {
    return Fingerprint.sha256(['bill', 'v' + Fingerprint.V, String(profileId || '-').toLowerCase(), accountKey || '-',
      Fingerprint._date(start), Fingerprint._date(end)].join('|'));
  },

  /**
   * Every charge line, in a fixed order: code (or slot), kWh, rate, cents. A line is any object under
   * charges with a numeric amount, or one in an array there (the clauses), so a new kind of line counts too.
   */
  _lines(charges) {
    const F = Fingerprint, out = [];
    const num = (x, f) => (x == null || x === '' ? '' : f(x));
    const line = (slot, l) => out.push([l.code || slot, num(l.kwh, F._kwh), num(l.rate, F._rate), F._cents(l.amount)].join(':'));
    Object.keys(charges || {}).sort().forEach(k => {
      const v = charges[k];
      if (Array.isArray(v)) v.forEach(l => { if (l && typeof l.amount === 'number') line(k, l); });
      else if (v && typeof v === 'object' && typeof v.amount === 'number') line(k, v);
    });
    return out.join(',');
  },

  /**
   * "Is it the same version of that bill?": kWh, this period's charges, reading type, days, the meter
   * readings and every charge line. A reissue that moves money between lines, or fixes the days or the
   * readings, differs even when kWh and the total don't. Labels are left out: a reprint isn't a change.
   */
  content(bill) {
    const F = Fingerprint, m = bill.meter || {};
    const n = x => (x == null || x === '' ? '' : +x);
    return F.sha256(['content', 'v' + F.V, F._kwh(bill.kwh), F._cents(bill.charges.current), m.readingType || 'unknown',
      n(bill.period && bill.period.days), n(m.prev), n(m.curr), F._lines(bill.charges)].join('|'));
  },

  /* ---------- Intake: the only way a bill gets into the app ---------- */
  _pick(obj, keys) {
    const out = {};
    keys.forEach(k => { if (obj && obj[k] !== undefined) out[k] = obj[k]; });
    return out;
  },
  _omit(obj, keys) {
    const out = Object.assign({}, obj);
    keys.forEach(k => { delete out[k]; });
    return out;
  },

  /** The account number an incoming record carries, if any (the importer or parser hands it over once). */
  rawAccount(raw) { return (raw && raw.account && raw.account.number) || null; },

  /** True when a stored bill predates fingerprints or still carries a field intake would drop. */
  needsIntake(bill) {
    const F = Fingerprint;
    const extra = (obj, keep) => Object.keys(obj || {}).some(k => keep.indexOf(k) < 0);
    return !bill.fingerprint || bill.fingerprint.v !== F.V || !bill.fingerprint.id || !bill.fingerprint.content ||
      extra(bill.account, F.ACCOUNT_KEEP.concat('key')) || extra(bill.meter, F.METER_KEEP) ||
      F.SOURCE_DROP.some(k => bill.source && k in bill.source) || F.TOP_DROP.some(k => k in bill);
  },

  /**
   * A copy of the record without anything that identifies the customer, plus its account key.
   * opts.salt       the browser's salt (needed to key an account number)
   * opts.keepKey    true for bills already stored here: keep their account.key.
   *                 false (default) for anything from outside: a key from another browser means nothing here.
   * opts.cache      a Map shared across one import so an account number is derived once
   * → Promise<bill>
   */
  intake(raw, opts) {
    const F = Fingerprint, o = opts || {};
    const number = F.rawAccount(raw);
    const kept = o.keepKey && raw.account && typeof raw.account.key === 'string' ? raw.account.key : null;
    let keyP;
    if (kept || !number) keyP = Promise.resolve(kept);
    else if (o.cache && o.cache.has(F.normAccount(number))) keyP = o.cache.get(F.normAccount(number));
    else {
      keyP = F.accountKey(number, o.salt);
      if (o.cache) o.cache.set(F.normAccount(number), keyP);
    }
    return keyP.then(key => {
      const bill = F._omit(raw, F.TOP_DROP.concat('fingerprint'));
      bill.account = F._pick(raw.account, F.ACCOUNT_KEEP);
      if (key) bill.account.key = key;
      bill.meter = F._pick(raw.meter, F.METER_KEEP);
      if (raw.source) bill.source = F._omit(raw.source, F.SOURCE_DROP);
      return bill;
    });
  },

  /** The bill with its fingerprints. A bill with no account key takes the workspace's (one account per workspace). */
  stamp(bill, profileId, workspaceKey) {
    const F = Fingerprint;
    const key = (bill.account && bill.account.key) || workspaceKey || null;
    const account = Object.assign({}, bill.account);
    if (key) account.key = key;
    return Object.assign({}, bill, {
      account,
      fingerprint: { v: F.V, id: F.billId(profileId, key, bill.period.start, bill.period.end), content: F.content(bill) }
    });
  },

  /** The distinct account keys among these bills. */
  keys(bills) {
    return Array.from(new Set(bills.map(b => b.account && b.account.key).filter(Boolean)));
  },

  /**
   * Sorts incoming (stamped) bills against the stored (stamped) ones.
   * → { added, duplicates, updated: [{ old, next }] }
   * Same bill = same fingerprint.id. A bill that starts or ends on the same day as a stored one, but not
   * both, is that bill reissued, so it counts as updated rather than as a second bill for the month.
   * A bill repeated inside the incoming list counts once; the last copy wins.
   */
  classify(existing, incoming) {
    const F = Fingerprint, lastById = {};
    incoming.forEach(b => { lastById[b.id] = b; lastById['fp:' + b.fingerprint.id] = b; });
    const out = { added: [], duplicates: [], updated: [] };
    incoming.forEach(b => {
      if (lastById[b.id] !== b || lastById['fp:' + b.fingerprint.id] !== b) return;
      const old = existing.find(e => e.fingerprint.id === b.fingerprint.id) || existing.find(e => e.id === b.id) ||
        existing.find(e => F._date(e.period.end) === F._date(b.period.end));
      if (!old) out.added.push(b);
      else if (old.fingerprint.id === b.fingerprint.id && old.fingerprint.content === b.fingerprint.content) out.duplicates.push(b);
      else out.updated.push({ old, next: b });
    });
    return out;
  },

  /** What an export carries: the bill without its account key or fingerprints (they only mean something in this browser). */
  forExport(bill) {
    const out = Fingerprint._omit(bill, ['fingerprint']);
    out.account = Fingerprint._omit(bill.account || {}, ['key']);
    return out;
  }
};

if (typeof module !== 'undefined') module.exports = Fingerprint;
