/* EnergíaPR — core.js
 * Shared state, DOM helpers, persistence, i18n (t / tHtml) and formatting.
 * Global scope, no modules (CLAUDE.md §2). Loaded first.
 */
'use strict';

/* ---------- State ---------- */
const State = {
  bills: [],          // raw bill records as imported (immutable, DESIGN.md §4)
  billOverrides: {},  // the user's edits by bill id: { path: value } (Calc.applyEdits); replaced, never mutated, on change
  source: null,       // 'sample' | 'user' | null
  salt: null,         // account-key salt (js/bill-hash.js); null until an account number is seen
  loaded: false,      // true once stored bills have been read
  lang: 'en',
  detailLevel: 'simple',
  view: 'home'
};

/* ---------- DOM helpers ---------- */
function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function escapeAttr(s) { return escapeHtml(s); }

/* ---------- Persistence (localStorage, prefixed; never call localStorage directly) ---------- */
const LS_PREFIX = 'utility-bills.';
function lsGet(key, fallback) {
  try {
    const raw = window.localStorage.getItem(LS_PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch (e) { return fallback; }
}
function lsSet(key, value) {
  try { window.localStorage.setItem(LS_PREFIX + key, JSON.stringify(value)); return true; }
  catch (e) { return false; }
}
function lsRemoveAll() {
  try {
    const keys = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.indexOf(LS_PREFIX) === 0) keys.push(k);
    }
    keys.forEach(k => window.localStorage.removeItem(k));
  } catch (e) { /* storage blocked: nothing to clear */ }
}

/* ---------- Tiny event bus ---------- */
const Bus = {
  _h: {},
  on(evt, fn) { (this._h[evt] = this._h[evt] || []).push(fn); },
  emit(evt, data) { (this._h[evt] || []).forEach(fn => fn(data)); }
};

/* ---------- i18n ----------
 * Strings live in js/i18n/<area>.js files, each calling I18N.add({ en: {...}, es: {...} }).
 * They are JS (not JSON) so the app also works when index.html is opened from disk.
 * Keys are flat dotted strings. Plurals: key.one / key.other, chosen by vars.n.
 */
const I18N = {
  dict: { en: {}, es: {} },
  missing: new Set(),
  add(packs) {
    Object.keys(packs).forEach(lang => {
      this.dict[lang] = Object.assign(this.dict[lang] || {}, packs[lang]);
    });
  }
};

function locale() { return State.lang === 'es' ? 'es-PR' : 'en-PR'; }

function _lookup(key, vars) {
  const d = I18N.dict[State.lang] || {};
  if (vars && typeof vars.n === 'number') {
    const cat = new Intl.PluralRules(locale()).select(vars.n);
    if (d[key + '.' + cat] != null) return d[key + '.' + cat];
    if (d[key + '.other'] != null) return d[key + '.other'];
  }
  if (d[key] != null) return d[key];
  I18N.missing.add(State.lang + ':' + key);
  const en = I18N.dict.en || {};
  return en[key] != null ? en[key] : key;
}

/** Plain text. {name} placeholders are replaced with vars[name]. */
function t(key, vars) {
  const s = _lookup(key, vars);
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m)) : s;
}

/** HTML-safe text: the template and every var are escaped; **x** becomes <strong>x</strong>. */
function tHtml(key, vars) {
  let s = escapeHtml(_lookup(key, vars));
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? escapeHtml(vars[k]) : m));
  return s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

/** Picks the Simple or Detailed variant: tl('home', 'lead') → home.simple.lead | home.detailed.lead */
function tl(area, key, vars) { return t(area + '.' + State.detailLevel + '.' + key, vars); }
function tlHtml(area, key, vars) { return tHtml(area + '.' + State.detailLevel + '.' + key, vars); }
function isDetailed() { return State.detailLevel === 'detailed'; }

/* ---------- Formatting (Intl, active locale, USD) ---------- */
const Fmt = {
  /** "—" for a value that doesn't exist (null, or a division by zero), never a made-up 0 */
  NONE: '—',
  _ok(v) { return v != null && isFinite(v); },
  num(v, digits) {
    if (!Fmt._ok(v)) return Fmt.NONE;
    const d = digits == null ? 0 : digits;
    return new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  },
  money(v) {
    return new Intl.NumberFormat(locale(), { style: 'currency', currency: 'USD' }).format(v);
  },
  moneyRound(v) {
    return new Intl.NumberFormat(locale(), { style: 'currency', currency: 'USD', maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(v);
  },
  /** $/kWh → "27.6¢" */
  cents(ratePerKwh, digits) {
    return Fmt._ok(ratePerKwh) ? Fmt.num(ratePerKwh * 100, digits == null ? 1 : digits) + '¢' : Fmt.NONE;
  },
  pct(v, digits) {
    if (!Fmt._ok(v)) return Fmt.NONE;
    return new Intl.NumberFormat(locale(), { style: 'percent', maximumFractionDigits: digits || 0, minimumFractionDigits: digits || 0 }).format(v);
  },
  /** Direction of a change as shown (whole %): 'up' | 'down' | 'same', or null when there is none */
  dir(v) {
    if (!Fmt._ok(v)) return null;
    return Math.round(v * 100) === 0 ? 'same' : (v > 0 ? 'up' : 'down');
  },
  /** Absolute % with an arrow: ↑ 26% / ↓ 4% / → 0% */
  delta(v) {
    const d = Fmt.dir(v);
    if (!d) return Fmt.NONE;
    return { up: '↑', down: '↓', same: '→' }[d] + ' ' + Fmt.pct(Math.abs(v));
  },
  _d(iso) { return new Date(iso + 'T00:00:00Z'); },
  /** English month names come capitalised; Spanish ones stay lowercase, as written mid-sentence. */
  _cap(s) { return s; },
  /** "Oct 2026" from an ISO date or "YYYY-MM" */
  monthYear(iso) {
    const s = iso.length === 7 ? iso + '-15' : iso;
    return Fmt._cap(new Intl.DateTimeFormat(locale(), { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Fmt._d(s)).replace('.', ''));
  },
  /** "October 2026" */
  monthYearLong(iso) {
    const s = iso.length === 7 ? iso + '-15' : iso;
    return Fmt._cap(new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Fmt._d(s)));
  },
  /** "Oct" */
  month(iso) {
    const s = iso.length === 7 ? iso + '-15' : iso;
    return Fmt._cap(new Intl.DateTimeFormat(locale(), { month: 'short', timeZone: 'UTC' }).format(Fmt._d(s)).replace('.', ''));
  },
  /** "Nov 14, 2026" / "14 nov 2026" */
  date(iso) {
    return new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Fmt._d(iso)).replace('.', '');
  },
  /** "Nov 14, 2026" in both languages (ES "Ene 5, 2026"): a date that stands alone, like a version's on Latest changes. */
  dateMDY(iso) {
    const parts = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).formatToParts(Fmt._d(iso));
    const get = type => (parts.find(x => x.type === type) || {}).value || '';
    const m = get('month').replace('.', '').slice(0, 3);   // MMM: "Sept" becomes "Sep"
    return `${m.charAt(0).toUpperCase()}${m.slice(1)} ${get('day')}, ${get('year')}`;
  },
  year(iso) { return iso.slice(0, 4); }
};

/* ---------- Settings helpers ---------- */
/** First visit (nothing saved): Spanish when the browser's first language is Spanish, English otherwise. */
function browserLang() {
  const l = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
  return /^es\b/i.test(l) ? 'es' : 'en';
}
function setLang(lang) {
  State.lang = lang === 'es' ? 'es' : 'en';
  lsSet('lang', State.lang);
  document.documentElement.lang = State.lang;
  Bus.emit('settings');
}
function setDetailLevel(level) {
  State.detailLevel = level === 'detailed' ? 'detailed' : 'simple';
  lsSet('detailLevel', State.detailLevel);
  Bus.emit('settings');
}
/** Christmas logo (#190): December and January, by the visitor's own date. */
function isHolidaySeason(date) { const m = (date || new Date()).getMonth(); return m === 11 || m === 0; }

function appVersion() { return document.documentElement.getAttribute('data-version') || ''; }
/** The open pull request's number while testing its branch (#121); empty on master. Set by /draft-pr, cleared by the version commit. */
function appPr() { const n = document.documentElement.getAttribute('data-pr') || ''; return /^\d+$/.test(n) ? n : ''; }
/** The commit a staging preview was built from, short (#187). Never in the repository: the staging deploy writes data-commit
 *  into the copy of index.html it uploads, so it's empty on master, on production and in a local checkout. */
function appCommit() { const c = document.documentElement.getAttribute('data-commit') || ''; return /^[0-9a-f]{7,40}$/.test(c) ? c.slice(0, 7) : ''; }
/** A copy of master on staging, shown by a pull request's **Live** button (#183): the staging deploy writes data-live into it,
 *  with its commit. Never in the repository, so false on production and in a local checkout. */
function appLive() { return document.documentElement.hasAttribute('data-live'); }
/** The commit of a local checkout (#225): read once at boot from the checkout's own .git folder by readLocalCommit(), into
 *  data-local-commit. Empty on file:// (browsers block it), on staging and production (no .git is ever deployed) and on master. */
function appLocalCommit() { const c = document.documentElement.getAttribute('data-local-commit') || ''; return /^[0-9a-f]{7,40}$/.test(c) ? c.slice(0, 7) : ''; }
/** On a pull request's branch served from a local checkout (data-pr set, no data-commit from a staging deploy), reads the
 *  checked-out commit from .git/HEAD (and the branch's ref, loose or packed) and calls done() once it's known. The only request
 *  for a file outside the app (#225), and only there: staging and production never have data-pr without data-commit. */
function readLocalCommit(done) {
  if (!appPr() || appCommit() || !/^https?:$/.test(location.protocol) || typeof fetch !== 'function') return;
  const get = path => fetch('.git/' + path, { cache: 'no-store', credentials: 'same-origin' }).then(r => r.ok ? r.text() : '');
  get('HEAD').then(head => {
    head = head.trim();
    if (/^[0-9a-f]{40}$/.test(head)) return head;
    const ref = (head.match(/^ref: (refs\/[\w.\/-]+)$/) || [])[1];
    if (!ref) return '';
    return get(ref).then(sha => sha.trim() || get('packed-refs').then(packed => {
      const line = packed.split('\n').find(l => l.endsWith(' ' + ref));
      return line ? line.split(' ')[0] : '';
    }));
  }).then(sha => {
    if (!/^[0-9a-f]{40}$/.test(sha || '')) return;
    document.documentElement.setAttribute('data-local-commit', sha);
    done();
  }).catch(() => {});
}
/** "EnergíaPR v0.7.15" on master. On a pull request's branch, where the version is set only before merging (#144), the PR
 *  instead (#187, #225): "Staging · PR #N · abc1234" on its staging preview (the deploy wrote the commit), so a tester can tell
 *  it shows the latest push; "Local · PR #N · abc1234" in a local checkout (the commit read from its .git, or "Local · PR #N"
 *  when it can't be). On staging's copy of master (Live, #183): "Staging · Live · abc1234". */
function appLabel() {
  const pr = appPr(), commit = appCommit();
  if (!pr && commit && appLive()) return t('shell.live') + ' · ' + t('shell.commit', { sha: commit });
  if (!pr) return 'EnergíaPR v' + appVersion();
  if (!commit) { const local = appLocalCommit(); return t('shell.local', { n: pr }) + (local ? ' · ' + t('shell.commit', { sha: local }) : ''); }
  return t('shell.preview', { n: pr }) + ' · ' + t('shell.commit', { sha: commit });
}
