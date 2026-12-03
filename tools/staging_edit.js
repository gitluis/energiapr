/* Staging Edit panel (#246, phase 1: text, notes and styles): change a pull request's text and look, and leave notes, right on
 * dev.mienergiapr.com, then copy it all as one comment for the PR. Added to each staging copy at deploy time by
 * tools/make_staging_site.py (inlined after the bar's buttons); never part of the app, so production never has it.
 * Chart settings: #210 (phase 2). Layout: later.
 *
 * The Edit panel button (#244) opens and closes the panel; Esc and a second click close it. While it's open the app's links and
 * buttons don't act: a click (tap) picks an element. Desktop: a 380 px panel on the right, pushing the page aside. Phone: a
 * bottom sheet with Text | Style | Note tabs.
 * - Applies to: All like this (default: every element with the same classes, changed by one style rule, so it follows the page
 *   as it renders) or This one only (an exception, set on that element).
 * - Text: matched to its English or Spanish entry in the app's text files (I18N.dict, the language on screen); {name} values come
 *   back as {name}, **bold** as **bold**. Numbers from the bills can't be changed. Put back undoes it.
 * - Style: the app's colours (docs/VISUAL-DESIGN.md §5.1) as circles, then any colour from a picker or a # code (marked New
 *   colour); a see-through colour shows how opaque it is ("accent at 50%"); the app's two fonts, size, weight, border width
 *   and colour, corners; a warning when text gets hard to read (see-through colours blended over what's behind them).
 * - Chart (#210): picking a chart (a Chart.js canvas) shows a search, then seven groups, all closed: Size, Y axis, X axis, Series,
 *   Bars, Labels, Tooltip. Each setting is laid over the chart as built by a staging-only Chart.js plugin each time it draws, so
 *   it stays through Explain, a language switch and a reload. Its data never changes. On a phone it's the Chart tab.
 * - Note: a note on anything.
 * - Footer: N changes, Undo, Reset (puts back everything) and Copy (Text, Style, Charts and Notes for the PR).
 * Kept in this tab only (sessionStorage 'staging-edit'), apart from the app's saved data.
 * Plain script, no request, nothing from another site. window.StagingEdit is for tools/check_staging_site.py.
 */
(function () {
  'use strict';
  var STORE = 'staging-edit';
  var on = false, sel = null, scope = 'all', tab = null, pickOpen = null, copyOpen = false, hoverEl = null, textSnap = false;
  var data = load(), hist = [];
  var originals = new WeakMap();   // each edited element's markup before its first edit
  var textEls = {};                // edit id → the elements showing it, so Undo can bring an edit back
  var ownVars = new WeakMap();     // each edited element's own {name} values (two elements can share one entry)

  function blank() { return { edits: [], notes: [], groups: {}, ones: [], charts: {} }; }
  function load() {
    try {
      var d = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      if (d && d.edits && d.notes) { d.groups = d.groups || {}; d.ones = d.ones || []; d.charts = d.charts || {}; return d; }   // kept by an earlier Edit mode too
    } catch (e) {}
    return blank();
  }
  function save() { try { sessionStorage.setItem(STORE, JSON.stringify(data)); } catch (e) {} }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function push() { hist.push(clone(data)); if (hist.length > 50) hist.shift(); }

  function $(id) { return document.getElementById(id); }
  function norm(s) { return String(s).replace(/[\s ]+/g, ' ').trim(); }
  function inTool(el) { return !!(el && el.closest && el.closest('#staging-bar, #se-panel')); }
  function lang() { try { return State.lang; } catch (e) { return document.documentElement.lang || 'en'; } }
  function page() { return location.hash.split('?')[0] || '#/'; }
  function phone() { return !!(window.matchMedia && matchMedia('(max-width: 760px)').matches); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function short(s, n) { return s.length <= n ? s : s.slice(0, n - 1) + '…'; }

  /* An element's text with <strong>/<b> written back as **…**, the way the text files mark bold. */
  function marked(el) {
    var c = el.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll('strong, b'), function (b) { b.replaceWith('**' + b.textContent + '**'); });
    Array.prototype.forEach.call(c.querySelectorAll('br'), function (b) { b.replaceWith(' '); });
    return norm(c.textContent);
  }
  function setMarked(el, text) {   // **…** back to bold on the page
    el.innerHTML = esc(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  }

  /* ---------- matching text to its entry ---------- */
  var index = {}, sizes = {};
  function reEsc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function entries(l) {
    var dict = {};
    try { dict = I18N.dict[l] || {}; } catch (e) {}
    var size = Object.keys(dict).length;
    if (index[l] && sizes[l] === size) return index[l];   // rebuilt when a text file adds entries
    sizes[l] = size;
    index[l] = Object.keys(dict).filter(function (k) { return typeof dict[k] === 'string'; }).map(function (k) {
      var tpl = norm(dict[k]), names = [];
      var src = reEsc(tpl).replace(/\\\{(\w+)\\\}/g, function (m, n) { names.push(n); return '(.+?)'; });
      var lit = tpl.replace(/\{\w+\}/g, '').replace(/\*\*/g, '').replace(/\s/g, '').length;
      return { key: k, tpl: tpl, names: names, lit: lit, re: new RegExp('^' + src + '$'),
               plain: new RegExp('^' + src.replace(/\\\*\\\*/g, '') + '$') };
    }).filter(function (e) { return !e.names.length || e.lit >= 3; });   // '{month}' alone would match any text
    return index[l];
  }
  function match(withBold, plain, l) {
    var found = [];
    entries(l).forEach(function (e) {
      var m = e.re.exec(withBold) || e.plain.exec(plain);
      if (m) found.push({ key: e.key, tpl: e.tpl, lit: e.lit, vars: e.names.map(function (n, i) { return [n, m[i + 1]]; }) });
    });
    var exact = found.filter(function (f) { return !f.vars.length; });   // a fixed text beats a template that also fits
    if (exact.length) return exact;
    var most = Math.max.apply(null, found.map(function (f) { return f.lit; }).concat([0]));
    return found.filter(function (f) { return f.lit === most; });   // and the template with the most fixed words beats the rest
  }
  /* The new text as an entry: each {name}'s value on screen goes back to {name}. */
  function toTemplate(text, vars) {
    var lost = [];
    vars.forEach(function (v) {
      var i = v[1] ? text.indexOf(v[1]) : -1;
      if (i < 0) lost.push(v[0]); else text = text.slice(0, i) + '{' + v[0] + '}' + text.slice(i + v[1].length);
    });
    return { text: text, lost: lost };
  }

  /* Where an element is, in words: its tag, its text and the heading above it. */
  function describe(el, was) {
    var text = was != null ? was : norm(el.textContent), sec = el.closest('section, .card, article, header, footer, main, nav');
    var h = sec && sec.querySelector('h1, h2, h3, h4');
    var where = h && h !== el && !el.contains(h) ? ' under "' + short(norm(h.textContent), 40) + '"' : '';
    return el.tagName.toLowerCase() + (text ? ' "' + short(text, 50) + '"' : '') + where;
  }

  /* ---------- kinds of element: "All like this" ---------- */
  var STATE_CLASS = /^(se-|is-|has-)|^(active|open|on|off|selected|current|hover|focus)$/;
  var KIND = { 'eyebrow': 'eyebrows', 'card': 'cards', 'note': 'grey notes', 'btn.primary': 'primary buttons', 'btn': 'buttons',
               'pill-btn': 'pill buttons', 'tile-value': 'big numbers', 'tile': 'tiles', 'chip': 'chips', 'flag': 'flags',
               'tab': 'tabs', 'data-tag': 'data tags', 'legend': 'legends', 'icon-btn': 'icon buttons', 'footer-link': 'footer links',
               'total-card': 'total cards', 'hero-kwh': 'big numbers', 'fig': 'figures', 'chart-box': 'chart boxes', 'set-card': 'settings cards', 'menu-row': 'menu rows', 'brand': 'logos', 'wordmark': 'wordmarks' };
  var TAG = { h1: 'page titles', h2: 'titles', h3: 'small titles', h4: 'small titles', p: 'paragraphs', span: 'text', a: 'links',
              button: 'buttons', li: 'list items', td: 'table cells', th: 'table headers', strong: 'bold text', b: 'bold text',
              canvas: 'charts', label: 'labels', small: 'small text', div: 'blocks', svg: 'icons', img: 'images' };
  function classesOf(el) {
    return Array.prototype.filter.call(el.classList || [], function (c) { return !STATE_CLASS.test(c); });
  }
  function kindOf(el) {
    var cls = classesOf(el), tag = el.tagName.toLowerCase();
    if (cls.length) {
      var s = '.' + cls.join('.'), k = cls.join('.');
      return { sel: s, name: KIND[k] || KIND[cls[0]] || (tag === 'button' ? k + ' buttons' : '“' + k + '” elements') };
    }
    var up = el.parentElement;
    while (up && up !== document.body && !classesOf(up).length) up = up.parentElement;
    if (!up || up === document.body) return { sel: tag, name: TAG[tag] || tag + ' elements' };
    var u = kindOf(up);
    var name = (TAG[tag] || tag + ' elements') + ' in ' + u.name;
    return { sel: u.sel + ' ' + tag, name: name };
  }
  function matches(s) {   // the app's elements of a kind, never the bar's or the panel's
    var all = [];
    try { all = document.querySelectorAll(s); } catch (e) {}
    return Array.prototype.filter.call(all, function (x) { return !inTool(x); });
  }

  /* ---------- the app's colours and the style properties ---------- */
  var INK = [['ink', '#13202D'], ['ink-2', '#2C3B49'], ['muted', '#4A5866'], ['accent', '#1F5C9E'], ['bar', '#2F6DB0'], ['peak', '#D9841A'],
             ['ok-ink', '#1D5E33'], ['danger-ink', '#B5474B'], ['bg (white)', '#FFFFFF']];
  var FILL = [['none', 'transparent'], ['bg (white)', '#FFFFFF'], ['surface-2', '#F2F5F7'], ['band', '#EEF2F6'], ['info-bg', '#E7F0F9'],
              ['warn-bg', '#FFF3DC'], ['ok-bg', '#E5F4EA'], ['accent', '#1F5C9E'], ['ink', '#13202D']];
  var LINE = [['line', '#D6DEE5'], ['line-soft', '#E3E9EE'], ['control', '#C9D3DC'], ['axis', '#9AA9B6'], ['accent', '#1F5C9E'],
              ['ink', '#13202D'], ['est-line', '#C47612']];
  var WEIGHTS = [[400, 'Regular'], [600, 'Semibold'], [700, 'Bold'], [800, 'Extra bold']];
  var RADII = [[0, '0'], [8, '8'], [12, '12'], [14, '14'], [999, 'Pill']];
  var FONTS = { next: "'Atkinson Hyperlegible Next', 'Segoe UI', system-ui, sans-serif", mono: "'Atkinson Hyperlegible Mono', ui-monospace, monospace" };
  var PROPS = [
    { p: 'color', label: 'Text colour', css: 'color', list: INK, text: true },
    { p: 'bg', label: 'Background', css: 'background-color', list: FILL },
    { p: 'font', label: 'Font', css: 'font-family', text: true },
    { p: 'size', label: 'Size', css: 'font-size', text: true },
    { p: 'weight', label: 'Weight', css: 'font-weight', text: true },
    { p: 'bw', label: 'Border width', css: 'border-width' },
    { p: 'bc', label: 'Border colour', css: 'border-color', list: LINE },
    { p: 'radius', label: 'Corners', css: 'border-radius' }
  ];
  function prop(p) { return PROPS.filter(function (x) { return x.p === p; })[0]; }
  function hex(c) {
    var m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c || '');
    if (!m) return 'transparent';
    if (m[4] !== undefined && +m[4] === 0) return 'transparent';
    var parts = [m[1], m[2], m[3]];
    if (m[4] !== undefined && Math.round(+m[4] * 100) < 100) parts.push(+m[4] * 255);   // see-through: keep it as #RRGGBBAA (#269); 99.5% and up reads as solid
    return '#' + parts.map(function (v) { return ('0' + Math.round(+v).toString(16)).slice(-2); }).join('').toUpperCase();
  }
  function solid(v) { return /^#[0-9A-F]{8}$/.test(v) ? v.slice(0, 7) : v; }                       // the colour without its transparency
  function opacity(v) { return /^#[0-9A-F]{8}$/.test(v) ? Math.round(parseInt(v.slice(7), 16) / 2.55) : 100; }   // how opaque, in %
  function seeThrough(v) { return opacity(v) < 100; }
  function hexOf(raw) {
    var v = String(raw || '').trim().toUpperCase();
    if (v && v[0] !== '#') v = '#' + v;
    if (/^#[0-9A-F]{3}$/.test(v)) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    return /^#[0-9A-F]{6}$/.test(v) ? v : null;
  }
  function read(el, p) {   // what the element shows now
    var s = getComputedStyle(el);
    if (p === 'color') return hex(s.color);
    if (p === 'bg') return hex(s.backgroundColor);
    if (p === 'bc') return hex(s.borderTopColor);
    if (p === 'font') return /Mono/i.test(s.fontFamily) ? 'mono' : 'next';
    if (p === 'size') return Math.round(parseFloat(s.fontSize));
    if (p === 'weight') return +s.fontWeight || 400;
    if (p === 'bw') return Math.round(parseFloat(s.borderTopWidth) || 0);
    if (p === 'radius') { var r = Math.round(parseFloat(s.borderTopLeftRadius) || 0); return r >= 999 ? 999 : r; }
  }
  function cssValue(p, v) {
    if (p === 'font') return FONTS[v];
    if (p === 'size' || p === 'bw' || p === 'radius') return v + 'px';
    return String(v);
  }
  function token(list, v) { var f = list.filter(function (x) { return x[1] === v; })[0]; return f ? f[0] : null; }
  function show(p, v) {
    var d = prop(p);
    if (d.list && seeThrough(v)) { var st = token(d.list, solid(v)); return (st ? st + ' ' : '') + solid(v) + ' at ' + opacity(v) + '%' + (st ? '' : ' (new colour)'); }
    if (d.list) { var t = token(d.list, v); return t ? t + (v === 'transparent' ? '' : ' ' + v) : v + ' (new colour)'; }
    if (p === 'font') return v === 'mono' ? 'Mono' : 'Next';
    if (p === 'weight') return (WEIGHTS.filter(function (w) { return w[0] === v; })[0] || [0, String(v)])[1];
    if (p === 'radius') return v >= 999 ? 'Pill' : v + ' px';
    return v + ' px';
  }
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function over(top, under) {   // a see-through colour laid over a solid one, as the screen shows it (#269)
    var a = opacity(top) / 100, t = rgb(top), u = rgb(under);
    return '#' + t.map(function (v, i) { return ('0' + Math.round(v * a + u[i] * (1 - a)).toString(16)).slice(-2); }).join('').toUpperCase();
  }
  function lum(h) {
    if (!h || h === 'transparent') return 1;
    var c = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(el) {   // the text colour against what's behind it, see-through layers blended (#269)
    var fg = read(el, 'color'), x = el, layers = [], bg;
    while (x && x.nodeType === 1) {
      bg = hex(getComputedStyle(x).backgroundColor);
      if (bg !== 'transparent') { layers.push(bg); if (!seeThrough(bg)) break; }
      x = x.parentElement;
    }
    bg = layers.length && !seeThrough(layers[layers.length - 1]) ? layers.pop() : '#FFFFFF';
    while (layers.length) bg = over(layers.pop(), bg);
    if (fg === 'transparent') fg = bg;
    else if (seeThrough(fg)) fg = over(fg, bg);
    var a = lum(fg), b = lum(bg);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }

  /* ---------- putting changes on the page ---------- */
  var rules = null;
  function applyStyles() {
    if (!rules) { rules = document.createElement('style'); rules.id = 'se-rules'; document.head.appendChild(rules); }
    var css = '';
    Object.keys(data.groups).forEach(function (s) {
      var g = data.groups[s], body = Object.keys(g.after).map(function (p) { return prop(p).css + ':' + cssValue(p, g.after[p]) + '!important'; }).join(';');
      if (body) css += s.split(',').map(function (x) { return x + ':not(#staging-bar):not(#staging-bar *):not(#se-panel):not(#se-panel *)'; }).join(',') + '{' + body + '}\n';
    });
    if (rules.textContent !== css) rules.textContent = css;
    data.ones.forEach(function (o) {   // an exception follows its element when the page renders again
      if (o.page !== page()) return;
      var el = matches(o.sel)[o.idx];
      if (!el) return;
      el.setAttribute('data-se-one', '');
      Object.keys(o.after).forEach(function (p) {
        var v = cssValue(p, o.after[p]);
        if (el.style.getPropertyValue(prop(p).css) !== v) el.style.setProperty(prop(p).css, v, 'important');
      });
    });
  }
  function clearOnes() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-se-one]'), function (el) {
      PROPS.forEach(function (d) { el.style.removeProperty(d.css); });
      el.removeAttribute('data-se-one');
    });
  }
  function applyTexts() {   // after Undo or Reset: each edited text shows its latest wording, or its own again
    Object.keys(textEls).forEach(function (id) {
      var e = data.edits.filter(function (x) { return x.id === id; })[0];
      textEls[id] = textEls[id].filter(function (el) { return document.contains(el); });
      if (!textEls[id].length) { delete textEls[id]; return; }
      textEls[id].forEach(function (el) {
        if (e) {
          var shown = e.keys.length && ownVars.has(el) ? fill(e.after, ownVars.get(el)) : e.shown;
          if (!originals.has(el)) originals.set(el, el.innerHTML);
          if (marked(el) !== norm(shown)) setMarked(el, shown);
          el.setAttribute('data-se-id', id); el.classList.add('se-changed');
        } else {
          if (originals.has(el)) { el.innerHTML = originals.get(el); originals.delete(el); }
          el.removeAttribute('data-se-id'); el.classList.remove('se-changed');
        }
      });
    });
  }
  function markNotes() {
    Array.prototype.forEach.call(document.querySelectorAll('.se-noted'), function (el) { el.classList.remove('se-noted'); });
    data.notes.forEach(function (n) { if (n.page !== page()) return; var el = matches(n.sel)[n.idx]; if (el) el.classList.add('se-noted'); });
  }
  function refresh() { clearOnes(); applyStyles(); applyTexts(); markNotes(); applyCharts(); outline(); save(); render(); }

  /* ---------- what's picked ---------- */
  function pickable(el) {
    if (!el || el.nodeType !== 1 || el === document.body || el === document.documentElement || inTool(el)) return null;
    if (el.closest('svg') && el.closest('svg').parentElement) el = el.closest('svg').parentElement;
    return el;
  }
  function textInfo(el) {   // can its text be changed, and what is it?
    if (el.tagName === 'CANVAS') return { chart: true };
    var t = norm(el.textContent);
    if (!t) return { why: 'Nothing to write here: change its look or leave a note.' };
    if (el.querySelector('div, p, section, ul, ol, li, table, h1, h2, h3, h4, canvas, input, select, textarea'))
      return { why: 'It holds other things: pick its text to change it.' };
    var id = el.getAttribute('data-se-id'), prev = id && data.edits.filter(function (e) { return e.id === id; })[0];
    if (prev) return { prev: prev, keys: prev.keys, before: prev.before, vars: ownVars.get(el) || prev.vars || [], value: marked(el) };
    var f = match(marked(el), t, lang());
    if (f.length) return { keys: f.map(function (x) { return x.key; }), before: f[0].tpl, vars: f[0].vars, value: marked(el) };
    if (/\d/.test(t)) return { why: 'This number comes from the bills, so only its look can change.' };
    return { keys: [], before: marked(el), vars: [], value: marked(el) };   // no entry: kept as text with no entry
  }
  function kinds(selector, p) {   // how many different values the kind shows now, its exceptions left out
    var seen = {};
    matches(selector).forEach(function (x) { if (!x.hasAttribute('data-se-one')) seen[String(read(x, p))] = 1; });
    return Object.keys(seen).length;
  }
  function locate(el) { var k = kindOf(el); return { sel: k.sel, idx: matches(k.sel).indexOf(el), name: k.name }; }
  function pick(el) {
    if (el !== sel) { cq = ''; copen = null; }   // a new chart starts with its search empty and every group closed
    var p0 = $('se-panel'), b0 = p0 && p0.querySelector('.se-body'); if (b0) b0.scrollTop = 0; if (p0) p0.scrollTop = 0;   // a new element starts at the top
    sel = el; pickOpen = null; copyOpen = false; textSnap = false;
    var info = textInfo(el);
    if (!tab || (tab === 'text' && (info.why || info.chart))) tab = info.why || info.chart ? 'style' : 'text';
    render(); outline();
  }
  function unpick() { sel = null; pickOpen = null; render(); outline(); }
  function outline() {
    Array.prototype.forEach.call(document.querySelectorAll('.se-sel, .se-like'), function (x) { x.classList.remove('se-sel', 'se-like'); });
    if (!on || !sel || !document.contains(sel)) return;
    sel.classList.add('se-sel');
    if (scope === 'all') matches(kindOf(sel).sel).forEach(function (x) { if (x !== sel) x.classList.add('se-like'); });
  }

  /* ---------- changing things ---------- */
  function setText(value) {
    if (!sel) return;
    var info = textInfo(sel);
    if (info.why || info.chart) return;
    if (!textSnap) { push(); textSnap = true; }
    var el = sel, id = el.getAttribute('data-se-id');
    if (!originals.has(el)) originals.set(el, el.innerHTML);
    if (!id) {
      id = info.keys.length ? info.keys.join('|') + '@' + lang() : page() + '@' + lang() + '@' + info.before;
      el.setAttribute('data-se-id', id);
    }
    textEls[id] = textEls[id] || [];
    if (textEls[id].indexOf(el) < 0) textEls[id].push(el);
    if (!ownVars.has(el)) ownVars.set(el, info.vars);
    var item = data.edits.filter(function (e) { return e.id === id; })[0];
    var tpl = toTemplate(value, info.vars);
    if (!item) {
      item = { id: id, keys: info.keys, lang: lang(), page: page(), before: info.before, vars: info.vars,
               where: info.keys.length ? undefined : describe(el, norm(el.textContent)) };
      data.edits.push(item);
    }
    item.after = info.keys.length ? tpl.text : value;
    item.lost = info.keys.length ? tpl.lost : [];
    item.shown = value;
    setMarked(el, value);
    if (norm(value) === norm(info.keys.length ? fill(item.before, info.vars) : item.before)) {   // back to its own words
      data.edits.splice(data.edits.indexOf(item), 1);
      applyTexts();   // every element showing this entry gets its own words back
    } else el.classList.add('se-changed');
    var row = $('se-panel') && $('se-panel').querySelector('.se-row'), pb = $('se-putback'), changed = el.hasAttribute('data-se-id');
    if (row && changed && !pb) row.insertAdjacentHTML('beforeend', '<button type="button" class="se-ghost se-link" id="se-putback">Put back</button>');
    if (pb && !changed) pb.remove();   // shown in place: a redraw would move the caret
    save(); foot();
  }
  function fill(tpl, vars) { (vars || []).forEach(function (v) { tpl = tpl.replace('{' + v[0] + '}', v[1]); }); return tpl; }
  function putBack() {
    if (!sel) return;
    var id = sel.getAttribute('data-se-id'), item = id && data.edits.filter(function (e) { return e.id === id; })[0];
    if (!item) return;
    push();
    data.edits.splice(data.edits.indexOf(item), 1);
    refresh();
  }
  function current(p) {   // the value shown in the panel: this one's exception, else its kind's change, else what it shows
    var loc = locate(sel), one = oneFor(loc), g = data.groups[loc.sel];
    if (one && p in one.after) return one.after[p];
    if (g && p in g.after) return g.after[p];
    return read(sel, p);
  }
  function oneFor(loc) { return data.ones.filter(function (o) { return o.page === page() && o.sel === loc.sel && o.idx === loc.idx; })[0]; }
  function setProp(p, v) {
    if (!sel) return;
    var loc = locate(sel);
    if (scope === 'all') {   // nothing to do only when the kind already has it and this one has no exception for it
      var g0 = data.groups[loc.sel], o0 = oneFor(loc);
      if (g0 && g0.after[p] === v && !(o0 && p in o0.after)) return;
    } else if (current(p) === v) return;
    push();
    if (scope === 'all') {
      var g = data.groups[loc.sel] || (data.groups[loc.sel] = { name: loc.name, before: {}, after: {} });
      if (!(p in g.before)) {   // what the kind shows now: one of them with no exception of its own
        var plain = matches(loc.sel).filter(function (x) { return !x.hasAttribute('data-se-one'); })[0] || sel;
        g.before[p] = read(plain, p);
        var n = kinds(loc.sel, p);
        if (n > 1) { g.mixed = g.mixed || {}; g.mixed[p] = n; }   // they didn't all look alike: say so here and in the copy
      }
      g.after[p] = v;
      if (g.after[p] === g.before[p]) { delete g.after[p]; delete g.before[p]; if (g.mixed) delete g.mixed[p]; }
      if (!Object.keys(g.after).length) delete data.groups[loc.sel];
      var o = oneFor(loc);
      if (o && p in o.after) { delete o.after[p]; delete o.before[p]; if (!Object.keys(o.after).length) data.ones.splice(data.ones.indexOf(o), 1); }   // "all" replaces its own value
    } else {
      var x = oneFor(loc);
      if (!x) { x = { page: page(), sel: loc.sel, idx: loc.idx, where: describe(sel), lang: lang(), before: {}, after: {} }; data.ones.push(x); }
      if (!(p in x.before)) x.before[p] = read(sel, p);
      x.after[p] = v;
      sel.setAttribute('data-se-one', '');
      if (x.after[p] === x.before[p]) { delete x.after[p]; delete x.before[p]; }
      if (!Object.keys(x.after).length) data.ones.splice(data.ones.indexOf(x), 1);
    }
    refresh();
  }
  function noteOf(loc) { return data.notes.filter(function (n) { return n.page === page() && n.sel === loc.sel && n.idx === loc.idx; })[0]; }
  function setNote(text) {
    if (!sel) return;
    var loc = locate(sel), n = noteOf(loc);
    if (!textSnap) { push(); textSnap = true; }
    if (!n && norm(text)) { n = { page: page(), lang: lang(), sel: loc.sel, idx: loc.idx, where: describe(sel), text: '' }; data.notes.push(n); }
    if (n) n.text = text;
    if (n && !norm(text)) data.notes.splice(data.notes.indexOf(n), 1);
    sel.classList.toggle('se-noted', !!norm(text));
    save(); foot();
  }
  function resetElement() {
    if (!sel) return;
    var loc = locate(sel), id = sel.getAttribute('data-se-id');
    push();
    data.edits = data.edits.filter(function (e) { return e.id !== id; });
    data.ones = data.ones.filter(function (o) { return !(o.page === page() && o.sel === loc.sel && o.idx === loc.idx); });
    data.notes = data.notes.filter(function (n) { return !(n.page === page() && n.sel === loc.sel && n.idx === loc.idx); });
    if (sel.tagName === 'CANVAS') delete data.charts[chartKey(sel)];
    refresh();
  }
  function undo() { if (!hist.length) return; data = hist.pop(); textSnap = false; refresh(); }
  function resetAll() { if (!count()) return; push(); data = blank(); textSnap = false; copyOpen = false; refresh(); }
  function count() {
    var n = data.edits.length + data.notes.filter(function (x) { return norm(x.text); }).length;
    Object.keys(data.groups).forEach(function (s) { n += Object.keys(data.groups[s].after).length; });
    data.ones.forEach(function (o) { n += Object.keys(o.after).length; });
    Object.keys(data.charts).forEach(function (k) { n += Object.keys(data.charts[k].after).length; });
    return n;
  }

  /* ---------- charts (#210, phase 2): settings tried on a chart, applied each time it draws ---------- */
  // Each chart is told apart by its canvas id on its page. A staging-only Chart.js plugin keeps what it was built with
  // (chart.$se) and lays the saved settings over it whenever the app draws it again, so they stay through Explain, a
  // language switch and a reload. Its data never changes: another chart type or new data is a note.
  var CGROUPS = [['size', 'Size'], ['y', 'Y axis'], ['x', 'X axis'], ['series', 'Series'], ['bars', 'Bars'], ['labels', 'Labels'], ['tooltip', 'Tooltip']];
  var SERIES_BAR = [['bar', '#2F6DB0'], ['accent', '#1F5C9E'], ['ink-2', '#2C3B49'], ['muted', '#4A5866'], ['axis', '#9AA9B6'], ['peak', '#D9841A']];
  var SERIES_LINE = [['ink', '#13202D'], ['accent', '#1F5C9E'], ['ink-2', '#2C3B49'], ['peak', '#D9841A'], ['danger-ink', '#B5474B'], ['ok-ink', '#1D5E33']];
  var PLUGIN_NAMES = { epEndLabel: 'Line end label', epBarValues: 'Bar values', epHLine: 'Reference line', epBands: 'Season band',
                       epRatePeriods: 'New-rates lines', epOutline: 'Corrected-bill outline' };
  var ONOFF = [['on', 'On'], ['off', 'Off']], SHOWN = [['on', 'Shown'], ['off', 'Hidden']];
  var cq = '', copen = null;   // the Chart section's search and its open group (one at a time; none to start)

  function chartOf(canvas) { try { return Chart.getChart(canvas) || null; } catch (e) { return null; } }
  function chartKey(canvas) { return page() + '|' + canvas.id; }
  function chartName(canvas) {
    var card = canvas.closest('.card, section'), hd = card && card.querySelector('h1, h2, h3, h4');
    return hd ? short(norm(hd.textContent), 50) : canvas.id;
  }
  function hexUp(c) { return typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c.trim()) ? c.trim().toUpperCase() : null; }
  function plainColour(v) {   // a dataset's own colour: the one most of its bars or its line use
    var list = Array.isArray(v) ? v : [v], n = {}, best = null;
    list.forEach(function (c) { var h = hexUp(c); if (h) { n[h] = (n[h] || 0) + 1; if (!best || n[h] > n[best]) best = h; } });
    return best;
  }
  function getPath(o, path) { for (var i = 0; i < path.length; i++) { if (o == null) return undefined; o = o[path[i]]; } return o; }
  function setPath(o, path, v) {   // undefined deletes, and never makes the objects on its way (a scales.y2 would be a new axis)
    for (var i = 0; i < path.length - 1; i++) {
      if (o[path[i]] == null || typeof o[path[i]] !== 'object') { if (v === undefined) return; o[path[i]] = {}; }
      o = o[path[i]];
    }
    if (v === undefined) delete o[path[path.length - 1]]; else o[path[path.length - 1]] = v;
  }
  var OPT_PATHS = [];
  ['x', 'y', 'y2'].forEach(function (a) {
    [['display'], ['beginAtZero'], ['grace'], ['ticks', 'maxTicksLimit'], ['ticks', 'callback'], ['ticks', 'maxRotation'], ['ticks', 'minRotation'],
     ['grid', 'display'], ['title', 'display']].forEach(function (p) { OPT_PATHS.push(['scales', a].concat(p)); });
  });
  OPT_PATHS.push(['plugins', 'legend'], ['plugins', 'tooltip', 'enabled']);
  Object.keys(PLUGIN_NAMES).forEach(function (k) { OPT_PATHS.push(['plugins', k]); });
  var DS_KEYS = ['hidden', 'backgroundColor', 'hoverBackgroundColor', 'borderColor', 'borderWidth', 'pointRadius', 'pointBackgroundColor',
                 'categoryPercentage', 'maxBarThickness'];
  function cut(v) { return Array.isArray(v) ? v.slice() : v; }
  function capture(chart) {   // what the chart was built with, before any setting
    if (chart.$se) return chart.$se;
    var o = chart.config.options || {}, box = chart.canvas.parentElement;
    chart.$se = {
      h: Math.round(parseFloat(box.style.height) || box.clientHeight || 300), hStyle: box.style.height,
      opts: OPT_PATHS.map(function (p) { return [p, cut(getPath(o, p))]; }),
      ds: chart.config.data.datasets.map(function (d) { var s = {}; DS_KEYS.forEach(function (k) { s[k] = cut(d[k]); }); return s; })
    };
    return chart.$se;
  }
  function restore(chart) {
    var b = capture(chart), o = chart.config.options;
    b.opts.forEach(function (x) { setPath(o, x[0], cut(x[1])); });
    chart.config.data.datasets.forEach(function (d, i) { DS_KEYS.forEach(function (k) { if (b.ds[i][k] === undefined) delete d[k]; else d[k] = cut(b.ds[i][k]); }); });
    chart.canvas.parentElement.style.height = b.hStyle;
  }
  /* The settings this chart offers, each with its value as built (base). */
  function chartDefs(chart) {
    var b = capture(chart), o = {}, defs = [];
    b.opts.forEach(function (x) { setPath(o, x[0], x[1]); });
    var sc = o.scales || {}, y = sc.y || {}, y2 = chart.config.options.scales && chart.config.options.scales.y2 ? sc.y2 || {} : null, x = sc.x || {};
    function add(k, g, label, kind, opts, base) { defs.push({ k: k, g: g, label: label, kind: kind, opts: opts, base: base }); }
    add('height', 'size', 'Height', 'step', { lo: 160, hi: 640, by: 20, unit: ' px' }, b.h);
    add('yShow', 'y', y2 ? 'Left axis' : 'Axis', 'seg', SHOWN, y.display === false ? 'off' : 'on');
    if (y2) add('y2Show', 'y', 'Right axis', 'seg', SHOWN, y2.display === false ? 'off' : 'on');
    add('yZero', 'y', 'Starts at', 'seg', [['0', '0'], ['auto', 'Auto']], y.beginAtZero ? '0' : 'auto');
    add('yTop', 'y', 'Headroom', 'seg', [['0', 'As built'], ['10', '+10%'], ['25', '+25%'], ['50', '+50%']], '0');
    add('yTicks', 'y', 'Ticks', 'seg', [['auto', 'Auto'], ['4', 'Fewer'], ['10', 'More']], 'auto');
    add('yGrid', 'y', 'Gridlines', 'seg', ONOFF, y.grid && y.grid.display === false ? 'off' : 'on');
    add('yTitle', 'y', 'Title', 'seg', SHOWN, y.title && y.title.display ? 'on' : 'off');
    add('xEvery', 'x', 'Month labels', 'seg', [['1', 'All'], ['2', 'Every 2nd'], ['3', 'Every 3rd'], ['6', 'Every 6th']], '1');
    add('xAngle', 'x', 'Label angle', 'seg', [['flat', 'Flat'], ['tilt', 'Tilted']], x.ticks && x.ticks.maxRotation > 0 ? 'tilt' : 'flat');
    var bars = false;
    chart.config.data.datasets.forEach(function (d, i) {
      var type = d.type || chart.config.type;
      var ds = chart.config.data.datasets;
      if (!d.label && ds.some(function (x) { return x !== d && x.label && x.data === d.data; })) return;   // a line's white halo follows it
      if (type === 'bar') bars = true;
      var name = d.label ? d.label + (type === 'line' ? ' (line)' : ' (bars)') : type === 'line' ? 'Line' : 'Bars', list = type === 'line' ? SERIES_LINE : SERIES_BAR;
      var base = plainColour(type === 'line' ? b.ds[i].borderColor : b.ds[i].backgroundColor) || list[0][1];
      if (!token(list, base)) list = [['as built', base]].concat(list);
      add('show' + i, 'series', name, 'seg', SHOWN, b.ds[i].hidden ? 'off' : 'on');
      add('color' + i, 'series', 'Colour', 'sw', list, base);
      if (type === 'line') {
        add('width' + i, 'series', 'Line width', 'step', { lo: 1, hi: 5, by: 0.5, unit: ' px' }, +b.ds[i].borderWidth || 3);
        add('dots' + i, 'series', 'Dots', 'seg', [['built', 'As built'], ['0', 'None'], ['3', '3 px'], ['5', '5 px']], 'built');
      }
    });
    if (bars) add('thick', 'bars', 'Thickness', 'seg', [['thin', 'Thin'], ['built', 'As built'], ['wide', 'Wide']], 'built');
    var lg = o.plugins && o.plugins.legend;
    add('legend', 'labels', 'Legend', 'seg', [['off', 'Off'], ['top', 'Top'], ['bottom', 'Bottom']], lg && lg.display ? (lg.position === 'bottom' ? 'bottom' : 'top') : 'off');
    Object.keys(PLUGIN_NAMES).forEach(function (k) {
      var v = o.plugins && o.plugins[k];
      if (v && typeof v === 'object' && Object.keys(v).length) add('pl:' + k, 'labels', PLUGIN_NAMES[k], 'seg', ONOFF, 'on');
    });
    add('tooltip', 'tooltip', 'On hover', 'seg', ONOFF, o.plugins && o.plugins.tooltip && o.plugins.tooltip.enabled === false ? 'off' : 'on');
    return defs;
  }
  function showC(d, v) {
    if (d.kind === 'step') return v + d.opts.unit;
    if (d.kind === 'sw') { var t = token(d.opts, v); return t ? t + ' ' + v : v; }
    var f = d.opts.filter(function (x) { return x[0] === v; })[0];
    return f ? f[1] : String(v);
  }
  /* Lays one setting over the chart as built. */
  function applyOne(chart, k, v) {
    var o = chart.config.options, ds = chart.config.data.datasets, axes = ['y', 'y2'].filter(function (a) { return o.scales && o.scales[a]; });
    var hover = function (c) { try { return Chart.helpers.getHoverColor(c); } catch (e) { return c; } };
    if (k === 'height') chart.canvas.parentElement.style.height = v + 'px';
    else if (k === 'yShow') setPath(o, ['scales', 'y', 'display'], v === 'on');
    else if (k === 'y2Show') setPath(o, ['scales', 'y2', 'display'], v === 'on');
    else if (k === 'yZero') axes.forEach(function (a) { setPath(o, ['scales', a, 'beginAtZero'], v === '0'); });
    else if (k === 'yTop') axes.forEach(function (a) { setPath(o, ['scales', a, 'grace'], v === '0' ? undefined : v + '%'); });
    else if (k === 'yTicks') axes.forEach(function (a) { setPath(o, ['scales', a, 'ticks', 'maxTicksLimit'], v === 'auto' ? undefined : +v); });
    else if (k === 'yGrid') setPath(o, ['scales', 'y', 'grid', 'display'], v === 'on');
    else if (k === 'yTitle') axes.forEach(function (a) { setPath(o, ['scales', a, 'title', 'display'], v === 'on'); });
    else if (k === 'xEvery') {
      var orig = getPath(o, ['scales', 'x', 'ticks', 'callback']), n = (chart.config.data.labels || []).length, every = +v;
      setPath(o, ['scales', 'x', 'ticks', 'callback'], function (value, index) {
        if ((n - 1 - index) % every) return '';   // the newest always keeps its label
        return orig ? orig.apply(this, arguments) : this.getLabelForValue(value);
      });
    } else if (k === 'xAngle') { setPath(o, ['scales', 'x', 'ticks', 'maxRotation'], v === 'tilt' ? 45 : 0); setPath(o, ['scales', 'x', 'ticks', 'minRotation'], v === 'tilt' ? 45 : 0); }
    else if (k === 'thick') ds.forEach(function (d) {
      if ((d.type || chart.config.type) !== 'bar') return;
      d.categoryPercentage = v === 'thin' ? 0.45 : v === 'wide' ? 0.95 : d.categoryPercentage;
      if (v === 'thin') d.maxBarThickness = 20; else if (v === 'wide') delete d.maxBarThickness;
    });
    else if (k === 'legend') setPath(o, ['plugins', 'legend'], v === 'off' ? { display: false } :
      { display: true, position: v, labels: { filter: function (it) { return !!it.text; } } });
    else if (k.indexOf('pl:') === 0) { if (v === 'off') setPath(o, ['plugins', k.slice(3)], false); }
    else if (k === 'tooltip') setPath(o, ['plugins', 'tooltip', 'enabled'], v === 'on');
    else {
      var m = /^(show|color|width|dots)(\d+)$/.exec(k);
      if (!m) return;
      var i = +m[2], d = ds[i], line = (d.type || chart.config.type) === 'line';
      var halo = ds.filter(function (x) { return !x.label && x.yAxisID === d.yAxisID && x.data === d.data; });   // its unnamed white halo
      if (m[1] === 'show') [d].concat(halo).forEach(function (x) { x.hidden = v === 'off'; });
      else if (m[1] === 'color') {
        var was = plainColour(line ? capture(chart).ds[i].borderColor : capture(chart).ds[i].backgroundColor);
        var swap = function (c) { return hexUp(c) === was ? v : c; };
        var swapH = function (c, j) { return Array.isArray(d.backgroundColor) && hexUp(capture(chart).ds[i].backgroundColor[j]) === was ? hover(v) : c; };
        if (line) { d.borderColor = v; d.pointBackgroundColor = Array.isArray(d.pointBackgroundColor) ? d.pointBackgroundColor.map(swap) : (hexUp(d.pointBackgroundColor) ? v : d.pointBackgroundColor); }
        else {
          d.backgroundColor = Array.isArray(d.backgroundColor) ? d.backgroundColor.map(swap) : swap(d.backgroundColor);
          if (Array.isArray(d.hoverBackgroundColor)) d.hoverBackgroundColor = d.hoverBackgroundColor.map(swapH);
          d.borderColor = Array.isArray(d.borderColor) ? d.borderColor.map(swap) : swap(d.borderColor);
        }
      } else if (m[1] === 'width') d.borderWidth = v;
      else if (m[1] === 'dots' && v !== 'built') d.pointRadius = +v;
    }
  }
  function applyChart(chart, live) {
    var c = data.charts[chartKey(chart.canvas)];
    if (!c && !chart.$seSet) return;
    restore(chart);
    if (c) Object.keys(c.after).forEach(function (k) { applyOne(chart, k, c.after[k]); });
    chart.$seSet = !!c;
    if (live) { chart.resize(); chart.update('none'); }
  }
  function applyCharts() {
    try { Object.keys(Chart.instances).forEach(function (i) { var ch = Chart.instances[i]; if (ch && ch.canvas && document.contains(ch.canvas)) applyChart(ch, true); }); } catch (e) {}
  }
  var chartsHooked = false;
  function hookCharts() {   // the plugin, once Chart.js has loaded
    if (chartsHooked || typeof Chart === 'undefined' || !Chart.register) return;
    chartsHooked = true;
    Chart.register({ id: 'stagingEdit', beforeInit: function (chart) { capture(chart); applyChart(chart, false); } });
    applyCharts();   // charts drawn before the plugin
  }
  function setChart(k, v) {
    var chart = sel && chartOf(sel);
    if (!chart) return;
    var key = chartKey(sel), d = chartDefs(chart).filter(function (x) { return x.k === k; })[0];
    if (!d) return;
    var c = data.charts[key], now = c && k in c.after ? c.after[k] : d.base;
    if (now === v) return;
    push();
    if (!c) c = data.charts[key] = { page: page(), id: sel.id, name: chartName(sel), after: {}, text: {} };
    if (v === d.base) { delete c.after[k]; delete c.text[k]; }
    else {
      c.after[k] = v;
      var gname = CGROUPS.filter(function (g) { return g[0] === d.g; })[0][1];
      var series = d.g === 'series' && !/^show/.test(k) ? chartDefs(chart).filter(function (x) { return x.k === 'show' + k.replace(/\D/g, ''); })[0] : null;
      c.text[k] = { setting: gname + ' · ' + (series ? series.label + ' · ' : '') + d.label, before: showC(d, d.base), after: showC(d, v) };
    }
    if (!Object.keys(c.after).length) delete data.charts[key];
    refresh();
  }
  function chartPart() {
    var chart = chartOf(sel);
    var h = '<section class="se-sec se-chartsec" aria-label="Chart settings">' +
      '<label class="se-q"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg>' +
      '<input type="search" id="se-cq" value="' + esc(cq) + '" placeholder="Try “gridlines”, “colour” or “legend”" aria-label="Search chart settings" autocomplete="off" spellcheck="false" enterkeyhint="search">' +
      (cq ? '<button type="button" class="se-qclear" id="se-cqclear" aria-label="Clear search">' + ICON.close + '</button>' : '') + '</label>';
    if (!chart) return h + '<p class="se-why">This chart hasn’t drawn (Chart.js didn’t load), so it has no settings to change. Leave a note instead.</p></section>';
    var defs = chartDefs(chart), c = data.charts[chartKey(sel)] || { after: {} }, fq = fold(cq.trim()), any = false;
    CGROUPS.forEach(function (g) {
      var all = defs.filter(function (d) { return d.g === g[0]; });
      if (!all.length) return;
      var gHit = fq && fold(g[1]).indexOf(fq) >= 0;
      var hits = all.filter(function (d) {
        if (!fq || gHit) return true;
        var words = d.label + ' ' + (d.kind === 'step' ? '' : d.opts.map(function (o) { return o.join(' '); }).join(' '));
        if (/^(color|width|dots)\d/.test(d.k)) words += ' ' + defs.filter(function (x) { return x.k === 'show' + d.k.replace(/\D/g, ''); })[0].label;
        return fold(words).indexOf(fq) >= 0;
      });
      if (!hits.length) return;
      any = true;
      var open = fq ? true : copen === g[0], n = all.filter(function (d) { return d.k in c.after; }).length;
      h += '<div class="se-cg"><button type="button" class="se-cgh" data-cgroup="' + g[0] + '" aria-expanded="' + open + '">' +
           '<span class="se-cgn">' + g[1] + '</span>' + (n ? '<span class="se-now">' + n + ' changed</span><span class="se-dot" aria-label="Changed"></span>' : '') +
           '<svg aria-hidden="true" class="se-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button>';
      if (open) {
        h += '<div class="se-cgb">';
        hits.forEach(function (d) {
          var v = d.k in c.after ? c.after[d.k] : d.base, lid = 'se-cl-' + d.k.replace(':', '-');
          h += '<div class="se-crow"><span class="se-plabel" id="' + lid + '">' + esc(d.label) + (d.k in c.after ? '<span class="se-dot" title="Changed" aria-label="Changed"></span>' : '') + '</span>';
          if (d.kind === 'seg') h += '<span class="se-seg" role="radiogroup" aria-labelledby="' + lid + '">' + d.opts.map(function (o) {
            return '<button type="button" role="radio" aria-checked="' + (o[0] === v) + '" data-ck="' + d.k + '" data-cv="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</span>';
          else if (d.kind === 'sw') h += '<span class="se-sws" role="radiogroup" aria-labelledby="' + lid + '">' + d.opts.map(function (o) {
            return '<button type="button" class="se-sw" role="radio" aria-checked="' + (o[1] === v) + '" data-ck="' + d.k + '" data-cv="' + o[1] + '" aria-label="' + o[0] + ', ' + o[1] + '" title="' + o[1] + '" style="background:' + o[1] + '"></button>'; }).join('') + '</span>';
          else h += '<span class="se-step"><button type="button" class="se-ghost" data-ck="' + d.k + '" data-cstep="-1" aria-label="' + esc(d.label) + ': less">−</button>' +
            '<span class="se-val">' + v + d.opts.unit + '</span><button type="button" class="se-ghost" data-ck="' + d.k + '" data-cstep="1" aria-label="' + esc(d.label) + ': more">+</button></span>';
          h += '</div>';
        });
        h += '</div>';
      }
      h += '</div>';
    });
    if (!any) h += '<div class="se-none-found" role="status"><b>No setting matches “' + esc(cq.trim()) + '”</b>' +
      '<span>Try a word like axis, colour or legend.</span><button type="button" class="se-pillbtn" id="se-cqclear2">Clear search</button></div>';
    h += '<p class="se-quiet">Changes this chart only; another chart type or new data is a note. Stays through Explain, a language switch and a reload.</p>';
    return h + '</section>';
  }
  function chartStep(k, dir) {
    var chart = sel && chartOf(sel); if (!chart) return;
    var d = chartDefs(chart).filter(function (x) { return x.k === k; })[0], c = data.charts[chartKey(sel)];
    var v = c && k in c.after ? c.after[k] : d.base;
    setChart(k, Math.max(d.opts.lo, Math.min(d.opts.hi, Math.round((v + dir * d.opts.by) * 10) / 10)));
  }
  function fold(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  /* ---------- the comment ---------- */
  function cell(s) { return String(s).replace(/\|/g, '\\|'); }
  function markdown() {
    var root = document.documentElement, pr = root.getAttribute('data-pr'), sha = (root.getAttribute('data-commit') || '').slice(0, 7);
    var out = ['### Staging edits · PR #' + pr + ' · commit `' + sha + '`', ''];
    var keyed = data.edits.filter(function (e) { return e.keys.length; }), loose = data.edits.filter(function (e) { return !e.keys.length; });
    if (keyed.length) {
      out.push('**Text** (' + keyed.length + ')', '', '| Entry | Language | Before | After |', '| --- | --- | --- | --- |');
      keyed.forEach(function (e) {
        var keys = e.keys.map(function (k) { return '`' + k + '`'; }).join(' or ');
        var after = cell(e.after) + (e.lost.length ? ' (no ' + e.lost.map(function (n) { return '{' + n + '}'; }).join(', ') + ' left)' : '');
        out.push('| ' + keys + ' | ' + e.lang.toUpperCase() + ' | ' + cell(e.before) + ' | ' + after + ' |');
      });
      out.push('');
    }
    if (loose.length) {
      out.push('**Text with no entry** (' + loose.length + ', worked out on the page)', '');
      loose.forEach(function (e) { out.push('- `' + e.page + '` · ' + e.lang.toUpperCase() + ' · ' + e.where + ': "' + e.before + '" → "' + e.after + '"'); });
      out.push('');
    }
    var style = [];
    Object.keys(data.groups).forEach(function (s) {
      var g = data.groups[s];
      Object.keys(g.after).forEach(function (p) {
        var mx = g.mixed && g.mixed[p];
        style.push([cap(g.name) + ' (`' + s + '`)', p, g.before[p], g.after[p], 'All like this' + (mx ? ' (they had ' + mx + ' different)' : '')]);
      });
    });
    data.ones.forEach(function (o) {
      Object.keys(o.after).forEach(function (p) { style.push(['`' + o.page + '` · ' + o.where + ' (`' + o.sel + '` #' + (o.idx + 1) + ')', p, o.before[p], o.after[p], 'This one only (exception)']); });
    });
    if (style.length) {
      out.push('**Style** (' + style.length + ')', '', '| Element | Property | Before | After | Applies to |', '| --- | --- | --- | --- | --- |');
      style.forEach(function (r) { out.push('| ' + cell(r[0]) + ' | ' + prop(r[1]).label + ' | ' + cell(show(r[1], r[2])) + ' | ' + cell(show(r[1], r[3])) + ' | ' + r[4] + ' |'); });
      out.push('');
    }
    var charts = [];
    Object.keys(data.charts).forEach(function (k) {
      var c = data.charts[k];
      Object.keys(c.after).forEach(function (s) { charts.push(['`' + c.page + '`', c.name + ' (`#' + c.id + '`)', c.text[s].setting, c.text[s].before, c.text[s].after]); });
    });
    if (charts.length) {
      out.push('**Charts** (' + charts.length + ')', '', '| Page | Chart | Setting | Before | After |', '| --- | --- | --- | --- | --- |');
      charts.forEach(function (r) { out.push('| ' + r.map(cell).join(' | ') + ' |'); });
      out.push('');
    }
    var notes = data.notes.filter(function (n) { return norm(n.text); });
    if (notes.length) {
      out.push('**Notes** (' + notes.length + ')', '');
      notes.forEach(function (n, i) { out.push((i + 1) + '. `' + n.page + '` · ' + n.lang.toUpperCase() + ' · ' + n.where + ': ' + norm(n.text)); });
      out.push('');
    }
    if (!keyed.length && !loose.length && !style.length && !charts.length && !notes.length) out.push('_No edits or notes._', '');
    out.push('**Before applying:** check each text edit’s Language. If an English (EN) edit looks meant for the Spanish text, ' +
             'or a Spanish (ES) edit for the English, don’t apply it: flag it in a reply here. "All like this" changes that kind of ' +
             'element everywhere in the app; "This one only" is an exception: ask before building it. A colour marked new colour ' +
             'isn’t one of the app’s: ask before adding it. A chart setting changes that chart only.');
    return out.join('\n');
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function one(name) {   // 'eyebrows' → 'eyebrow', 'chart boxes' → 'chart box', 'titles in cards' → 'title in cards'
    var parts = name.split(' in '), w = parts[0];
    w = /(x|ch|sh)es$/.test(w) ? w.slice(0, -2) : /s$/.test(w) ? w.slice(0, -1) : w;
    parts[0] = w; return parts.join(' in ');
  }

  /* ---------- the panel ---------- */
  var ICON = {
    close: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    pipette: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m14 4 6 6"/><path d="m17 7-9.5 9.5L5 19l-1-1 2.5-2.5L16 6"/></svg>',
    warn: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>'
  };
  function panel() {
    var p = $('se-panel');
    if (!p) {
      p = document.createElement('aside');
      p.id = 'se-panel';
      p.setAttribute('aria-label', 'Edit panel');
      document.body.appendChild(p);
      p.addEventListener('click', onPanelClick);
      p.addEventListener('input', onPanelInput);
      p.addEventListener('change', onPanelChange);
      p.addEventListener('focusin', function (e) { if (/TEXTAREA/.test(e.target.tagName)) textSnap = false; });
    }
    return p;
  }
  function render() {
    var p = $('se-panel');
    if (!on) { if (p) p.hidden = true; return; }
    p = panel();
    p.hidden = false;
    var ph = phone(), h = '';
    h += ph ? '<span class="se-grip" aria-hidden="true"></span>' : '';
    if (copyOpen) h += copyView();
    else if (!sel || !document.contains(sel)) { sel = null; h += empty(ph); }
    else h += picked(ph);
    h += foot(true);
    var focus = document.activeElement && p.contains(document.activeElement) ? document.activeElement.id : null;
    var body = p.querySelector('.se-body'), top = body && !copyOpen ? body.scrollTop : 0, ptop = copyOpen ? 0 : p.scrollTop;
    p.innerHTML = h;
    var nb = p.querySelector('.se-body'); if (nb && top) nb.scrollTop = top;   // a change keeps the panel where it was
    p.scrollTop = ptop;                                                         // on a phone the whole sheet scrolls
    if (focus && $(focus)) $(focus).focus({ preventScroll: true });
    if (copyOpen) { var t = $('se-out'); t.value = markdown(); t.select(); }
  }
  function empty(ph) {
    return '<div class="se-body"><h2 class="se-h">Edit panel</h2>' +
      '<p class="se-lead">' + (ph ? 'Tap' : 'Click') + ' anything on the page to change it.</p>' +
      '<ul class="se-list"><li><b>Text</b> in English or Spanish, whichever is on screen</li>' +
      '<li><b>Style</b>: colours, font, size, borders and corners</li><li><b>Chart</b>: axes, labels, series, legend and more, for a chart</li>' +
      '<li><b>Note</b>: a note on anything</li></ul>' +
      '<p class="se-quiet">Layout comes later.</p></div>';
  }
  function picked(ph) {
    var loc = locate(sel), info = textInfo(sel), n = matches(loc.sel).length, h = '';
    var text = norm(sel.textContent), sec = sel.closest('section, .card, article, header, footer, main, nav'), hd = sec && sec.querySelector('h1, h2, h3, h4');
    var canvas = sel.tagName === 'CANVAS';   // a chart: "Chart" over its card's title, as on the canvas
    var title = canvas ? chartName(sel) + ' chart' : text ? short(text, 60) : cap(loc.name);
    var under = !canvas && hd && hd !== sel && !sel.contains(hd) ? 'In \u201c' + short(norm(hd.textContent), 44) + '\u201d' : '';
    h += '<div class="se-head"><div class="se-titles"><span class="se-kind">' + esc(canvas ? 'chart' : one(loc.name)) + '</span><h2 class="se-h">' + esc(title) + '</h2>' +
         (under ? '<p class="se-quiet">' + esc(under) + '</p>' : '') + '</div>' +
         '<button type="button" class="se-ghost se-x" id="se-unpick" aria-label="Done with this element">' + ICON.close + '</button></div>';
    if (!info.chart) h += '<div class="se-scope"><label for="se-scope">Applies to</label><select id="se-scope">' +
         '<option value="all"' + (scope === 'all' ? ' selected' : '') + '>All ' + esc(loc.name) + ' (' + n + ' on this page)</option>' +
         '<option value="one"' + (scope === 'one' ? ' selected' : '') + '>This one only</option></select>' +
         (scope === 'one' ? '<span class="se-amber">An exception: Claude asks before building it.</span>'
                          : '<span class="se-quiet">Changes every ' + esc(one(loc.name)) + ' in the app (<code>' + esc(loc.sel) + '</code>). The dashed outlines show the others on this page.</span>') + '</div>';
    if (ph) {
      var tabs = [['text', 'Text', info.why || info.chart], ['style', info.chart ? 'Chart' : 'Style', false], ['note', 'Note', false]];
      h += '<div class="se-tabs" role="tablist" aria-label="Sections">' + tabs.map(function (t) {
        return '<button type="button" role="tab" class="se-tab" data-tab="' + t[0] + '" aria-selected="' + (tab === t[0]) + '"' + (t[2] ? ' disabled' : '') + '>' + t[1] + '</button>';
      }).join('') + '</div>';
    }
    h += '<div class="se-body">';
    if ((!ph && !info.chart) || tab === 'text') h += textPart(info, ph);
    if (!ph || tab === 'style') h += info.chart ? chartPart() : stylePart(info, ph);
    if (!ph || tab === 'note') h += notePart(loc, ph);
    h += '<button type="button" class="se-ghost se-link" id="se-reset-el">Reset this element</button></div>';
    return h;
  }
  function textPart(info, ph) {
    var h = '<section class="se-sec" aria-labelledby="se-th">';
    if (info.chart || info.why) h += ph ? '' : '<h3 class="se-h3" id="se-th">Text</h3>';
    if (info.chart) return h + '<p class="se-why">To change a chart’s title, pick its title.</p></section>';
    if (info.why) return h + '<p class="se-why">' + esc(info.why) + '</p></section>';
    var entry = info.keys.length ? 'Entry <code>' + esc(info.keys[0]) + '</code>' + (info.keys.length > 1 ? ' or ' + (info.keys.length - 1) + ' more' : '') : 'No entry: written on the page';
    var id = sel.getAttribute('data-se-id'), changed = !!(id && data.edits.some(function (e) { return e.id === id; }));
    h += '<div class="se-row">' + (ph ? '' : '<h3 class="se-h3" id="se-th">Text</h3>') + '<span class="se-lang">' + lang().toUpperCase() + '</span>' +
         (changed ? '<button type="button" class="se-ghost se-link" id="se-putback">Put back</button>' : '') + '</div>';
    h += '<textarea id="se-text" rows="2" aria-label="Text">' + esc(info.value) + '</textarea>';
    h += '<p class="se-quiet se-entry">' + entry + '. ' + (lang() === 'es' ? 'English' : 'Spanish') + ' gets its own edit.</p></section>';
    return h;
  }
  function stylePart(info, ph) {
    var h = '<section class="se-sec" aria-labelledby="se-sh">' + (ph ? '' : '<h3 class="se-h3" id="se-sh">Style</h3>');
    var hasText = !info.why || /number/.test(info.why);
    PROPS.forEach(function (d) {
      if (d.text && !hasText) return;
      if (d.p === 'bc' && !current('bw')) return;   // no border, no border colour
      var v = current(d.p), base = read(sel, d.p), loc = locate(sel), g = data.groups[loc.sel], one = oneFor(loc);
      var changed = !!((g && d.p in g.after) || (one && d.p in one.after));
      h += '<div class="se-prop"><span class="se-plabel" id="se-l-' + d.p + '">' + d.label + '<span class="se-now">' + esc(label(d, v)) + '</span>' +
           (changed ? '<span class="se-dot" title="Changed" aria-label="Changed"></span>' : '') + '</span>';
      if (d.list) {
        h += '<span class="se-sws" role="radiogroup" aria-labelledby="se-l-' + d.p + '">';
        d.list.forEach(function (c) {
          h += '<button type="button" class="se-sw" role="radio" aria-checked="' + (v === c[1]) + '" data-p="' + d.p + '" data-v="' + c[1] + '"' +
               ' aria-label="' + c[0] + (c[1] === 'transparent' ? '' : ', ' + c[1]) + '" title="' + (c[1] === 'transparent' ? 'none' : c[1]) + '"' +
               ' style="background:' + (c[1] === 'transparent' ? '#FFFFFF' : c[1]) + '">' + (c[1] === 'transparent' ? '<span class="se-none"></span>' : '') + '</button>';
        });
        var isNew = v !== 'transparent' && !seeThrough(v) && !token(d.list, v);   // a see-through colour matches no circle (#269)
        h += '<button type="button" class="se-sw se-pick" data-pickfor="' + d.p + '" aria-expanded="' + (pickOpen === d.p) + '" aria-label="' + d.label + ': any colour"' +
             ' title="Any colour"' + (isNew ? ' aria-checked="true" style="background:' + v + '"' : '') + '>' + ICON.pipette + '</button></span>';
        if (pickOpen === d.p) {
          var hv = v === 'transparent' ? '#FFFFFF' : solid(v);
          h += '<span class="se-picker"><input type="color" id="se-color-' + d.p + '" data-p="' + d.p + '" value="' + hv.toLowerCase() + '" aria-label="' + d.label + ': pick any colour">' +
               '<input type="text" id="se-hex-' + d.p + '" data-hexfor="' + d.p + '" value="' + (v === 'transparent' ? '' : solid(v)) + '" placeholder="#1F5C9E" maxlength="7" spellcheck="false" autocomplete="off" aria-label="' + d.label + ' as a # colour">' +
               (isNew ? '<span class="se-new">New colour</span>' : '') + '<span class="se-err" id="se-err-' + d.p + '" hidden>Use # and 6 digits or letters A to F, like #1F5C9E.</span></span>';
        }
      } else if (d.p === 'font') {
        h += seg(d.p, [['next', 'Next'], ['mono', 'Mono']], v);
      } else if (d.p === 'weight') {
        h += seg(d.p, WEIGHTS, v);
      } else if (d.p === 'radius') {
        h += seg(d.p, RADII, v);
      } else {
        h += '<span class="se-step"><button type="button" class="se-ghost" data-step="' + d.p + '" data-d="-1" aria-label="Smaller ' + d.label.toLowerCase() + '">−</button>' +
             '<span class="se-val">' + v + ' px</span><button type="button" class="se-ghost" data-step="' + d.p + '" data-d="1" aria-label="Bigger ' + d.label.toLowerCase() + '">+</button></span>';
      }
      if (scope === 'all') {
        var all = matches(loc.sel).length, done = g && d.p in g.after, mx = done ? (g.mixed && g.mixed[d.p]) || 0 : kinds(loc.sel, d.p);
        if (mx > 1) h += '<p class="se-mixed">These ' + all + ' ' + (done ? 'didn\u2019t' : 'don\u2019t') + ' all use the same ' + d.label.toLowerCase() +
          (done ? '' : ' now') + ' (' + mx + ' different).' + (done ? '' : ' All like this makes them the same.') + '</p>';
      }
      h += '</div>';
      void base;
    });
    if (hasText && contrast(sel) < 4.5) {
      h += '<p class="se-warn" role="alert">' + ICON.warn + '<span>This text may be hard to read: its contrast is ' + contrast(sel).toFixed(1) + ':1 (aim for 4.5:1).</span></p>';
    }
    h += '<p class="se-quiet">Point at a colour to see its # code. The last circle picks any colour, or type a # code; one that isn’t the app’s is marked New colour in the copy.</p>';
    return h + '</section>';
  }
  function label(d, v) {   // the value beside a property's name, as the canvas shows it
    if (d.list && seeThrough(v)) { var st = token(d.list, solid(v)); return (st ? st.replace(' (white)', '') : solid(v)) + ' at ' + opacity(v) + '%' + (st ? '' : ' \u00b7 new colour'); }
    if (d.list) { var t = token(d.list, v); return t ? t.replace(' (white)', '') : v === 'transparent' ? 'none' : v + ' \u00b7 new colour'; }
    return show(d.p, v);
  }
  function seg(p, opts, v) {
    return '<span class="se-seg" role="radiogroup" aria-labelledby="se-l-' + p + '">' + opts.map(function (o) {
      return '<button type="button" role="radio" aria-checked="' + (o[0] === v) + '" data-p="' + p + '" data-v="' + o[0] + '">' + o[1] + '</button>';
    }).join('') + '</span>';
  }
  function notePart(loc, ph) {
    var n = noteOf(loc);
    return '<section class="se-sec">' + (ph ? '' : '<h3 class="se-h3"><label for="se-note">Note</label></h3>') +
      '<textarea id="se-note" rows="2" placeholder="Anything else for this element"' + (ph ? ' aria-label="Note"' : '') + '>' + esc(n ? n.text : '') + '</textarea></section>';
  }
  function copyView() {
    return '<div class="se-body se-copy"><div class="se-head"><h2 class="se-h" id="se-copied">Copy</h2>' +
      '<button type="button" class="se-ghost se-x" id="se-closecopy" aria-label="Close">' + ICON.close + '</button></div>' +
      '<p class="se-lead" id="se-copymsg">Paste it as a comment on the PR.</p><textarea id="se-out" readonly rows="12" aria-labelledby="se-copied"></textarea></div>';
  }
  function foot(html) {
    var n = count(), text = n === 0 ? 'No changes yet' : n === 1 ? '1 change' : n + ' changes';
    var h = '<div class="se-foot"><span id="se-count">' + text + '</span>' +
      '<button type="button" class="se-ghost" id="se-undo"' + (hist.length ? '' : ' disabled') + '>Undo</button>' +
      '<button type="button" class="se-ghost" id="se-reset" title="Put back everything you changed"' + (n ? '' : ' disabled') + '>Reset</button>' +
      '<button type="button" class="se-primary" id="se-copy"' + (n ? '' : ' disabled') + '>Copy</button></div>';
    if (html) return h;
    var f = $('se-panel') && $('se-panel').querySelector('.se-foot');   // just the footer, so typing keeps its place
    if (f) f.outerHTML = h;
  }

  function onPanelClick(e) {
    var b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.id === 'se-unpick') unpick();
    else if (b.id === 'se-putback') putBack();
    else if (b.id === 'se-reset-el') resetElement();
    else if (b.id === 'se-undo') undo();
    else if (b.id === 'se-reset') resetAll();
    else if (b.id === 'se-copy') openCopy();
    else if (b.id === 'se-closecopy') { copyOpen = false; render(); }
    else if (b.dataset.tab) { tab = b.dataset.tab; render(); }
    else if (b.dataset.cgroup) { copen = copen === b.dataset.cgroup ? null : b.dataset.cgroup; render(); }
    else if (b.id === 'se-cqclear' || b.id === 'se-cqclear2') { cq = ''; render(); var f = $('se-cq'); if (f) f.focus(); }
    else if (b.dataset.cstep) chartStep(b.dataset.ck, +b.dataset.cstep);
    else if (b.dataset.ck) setChart(b.dataset.ck, b.dataset.cv);
    else if (b.dataset.pickfor) { pickOpen = pickOpen === b.dataset.pickfor ? null : b.dataset.pickfor; render(); }
    else if (b.dataset.step) { var p = b.dataset.step, v = current(p) + (+b.dataset.d); setProp(p, Math.max(p === 'size' ? 8 : 0, Math.min(p === 'size' ? 96 : 12, v))); }
    else if (b.dataset.p) { var q = b.dataset.p, raw = b.dataset.v; setProp(q, /^\d+$/.test(raw) ? +raw : raw); }
  }
  function onPanelInput(e) {
    var t = e.target;
    if (t.id === 'se-text') setText(t.value);
    else if (t.id === 'se-note') setNote(t.value);
    else if (t.id === 'se-cq') { cq = t.value; render(); var f = $('se-cq'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } }
  }
  function onPanelChange(e) {
    var t = e.target;
    if (t.id === 'se-scope') { scope = t.value; render(); outline(); }
    else if (t.type === 'color' && t.dataset.p) setProp(t.dataset.p, t.value.toUpperCase());   // on close: a redraw mid-pick would shut the picker
    else if (t.dataset.hexfor) {
      var v = hexOf(t.value), err = $('se-err-' + t.dataset.hexfor);
      if (err) err.hidden = !!v || !t.value;
      if (!v) return;
      setProp(t.dataset.hexfor, v);
    }
  }
  function openCopy() {
    if (!count()) return;
    var text = markdown();
    copyOpen = true; render();
    try { navigator.clipboard.writeText(text).then(function () { var m = $('se-copymsg'); if (m) m.textContent = 'Copied. Paste it as a comment on the PR.'; }, function () {}); } catch (e) {}
  }

  /* ---------- the bar's button ---------- */
  function paintButton() {
    var btn = $('se-toggle');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    var tip = on ? 'Close edit panel' : 'Open edit panel';
    btn.setAttribute('aria-label', tip); btn.setAttribute('data-tip', tip);
    btn.querySelector('.se-tlabel').textContent = tip;   // shown on a phone, beside the icon
    btn.setAttribute('aria-controls', 'se-panel');
  }
  function toggle() {
    on = !on;
    if (!on) { sel = null; copyOpen = false; pickOpen = null; hover(null); }
    document.body.classList.toggle('se-on', on);
    paintButton(); render(); outline();
  }
  function hover(el) {
    if (hoverEl) hoverEl.classList.remove('se-hover');
    hoverEl = el;
    if (el) el.classList.add('se-hover');
  }

  var CSS =
    'body.se-on .se-hover{outline:2px dashed #1F5C9E;outline-offset:2px;cursor:pointer}' +
    '.se-sel{outline:2px solid #1F5C9E!important;outline-offset:2px}' +
    '.se-like{outline:1.5px dashed #1F5C9E!important;outline-offset:2px}' +
    '.se-changed{background-image:linear-gradient(#FFF3C4,#FFF3C4)}' +
    '.se-noted{box-shadow:0 0 0 2px #F4C77A}' +
    'body.se-on{margin-right:380px}' +
    '#se-panel{position:fixed;z-index:2147483646;top:0;right:0;bottom:0;width:380px;display:flex;flex-direction:column;box-sizing:border-box;' +
      'background:#FFFFFF;color:#13202D;border-left:1px solid #D6DEE5;box-shadow:-6px 0 20px rgba(19,32,45,.08);' +
      "font:14px/1.4 'Atkinson Hyperlegible Next',system-ui,sans-serif;text-align:left}" +
    '#se-panel[hidden]{display:none}' +
    '#se-panel *{box-sizing:border-box}' +
    '#se-panel .se-body{flex:1 1 auto;min-height:0;overflow-y:auto;display:flex;flex-direction:column;gap:14px;padding:16px}' +
    '#se-panel .se-head{display:flex;align-items:flex-start;gap:8px;padding:16px 16px 0}' +
    '#se-panel .se-copy .se-head{padding:0}' +
    '#se-panel .se-h{min-width:0;margin:0;font-size:17px;font-weight:700;overflow-wrap:anywhere}' +
    '#se-panel .se-h3{margin:0;font-size:16px;font-weight:800}' +
    '#se-panel .se-titles{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}' +
    '#se-panel code{font-family:\'Atkinson Hyperlegible Mono\',ui-monospace,monospace;font-size:12px}' +
    '#se-panel .se-kind{font:600 12px/1.2 \'Atkinson Hyperlegible Mono\',ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;color:#4A5866}' +
    '#se-panel .se-now{font:400 12px/1.2 \'Atkinson Hyperlegible Mono\',ui-monospace,monospace;letter-spacing:.04em;color:#4A5866}' +
    '#se-panel .se-lead{margin:0;font-size:15px}' +
    '#se-panel .se-list{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:4px}' +
    '#se-panel .se-quiet{margin:0;font-size:13px;color:#4A5866}' +
    '#se-panel .se-amber{font-size:13px;font-weight:600;color:#6B3E00;background:#FFF3DC;border-radius:6px;padding:4px 8px;align-self:flex-start}' +
    '#se-panel .se-why{margin:0;padding:10px 12px;font-size:13px;color:#2C3B49;background:#F2F5F7;border-radius:8px}' +
    '#se-panel .se-scope{display:flex;flex-direction:column;gap:6px;margin:12px 16px 0;padding:12px;background:#F2F5F7;border-radius:10px}' +
    '#se-panel .se-scope label{font-size:13px;font-weight:700}' +
    '#se-panel select,#se-panel textarea,#se-panel input[type=text]{font:inherit;color:#13202D;background:#FFFFFF;border:1px solid #C9D3DC;border-radius:8px}' +
    '#se-panel select{height:40px;padding:0 10px;font-weight:600}' +
    '#se-panel textarea{width:100%;padding:8px 10px;resize:vertical}' +
    '#se-panel .se-sec{display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid #E3E9EE}' +
    '#se-panel .se-body > .se-sec:first-child{padding-top:0;border-top:0}' +
    '#se-panel .se-row{display:flex;align-items:center;gap:8px;font-size:13px;color:#4A5866}' +
    '#se-panel .se-entry code{font-family:\'Atkinson Hyperlegible Mono\',ui-monospace,monospace;font-size:12px}' +
    '#se-panel .se-lang{font-size:12px;font-weight:700;padding:0 7px;border-radius:999px;color:#173F66;background:#E7F0F9}' +
    '#se-panel .se-row .se-link{margin-left:auto}' +
    '#se-panel .se-row .se-h3{margin-right:2px}' +
    '#se-panel button{font:inherit;cursor:pointer}' +
    '#se-panel .se-ghost{height:36px;padding:0 10px;font-weight:600;color:#1F5C9E;background:transparent;border:0;border-radius:8px}' +
    '#se-panel .se-ghost:hover:not(:disabled){background:#F2F5F7}' +
    '#se-panel .se-ghost:disabled{color:#8A99A8;cursor:default}' +
    '#se-panel .se-x{width:36px;padding:0;display:flex;align-items:center;justify-content:center;color:#2C3B49}' +
    '#se-panel .se-link{align-self:flex-start;height:28px;padding:0 8px;font-size:13px}' +
    '#se-panel .se-prop{display:flex;flex-direction:column;gap:6px}' +
    '#se-panel .se-plabel{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;color:#13202D}' +
    '#se-panel .se-dot{width:7px;height:7px;border-radius:999px;background:#1F5C9E}' +
    '#se-panel .se-sws{display:flex;flex-wrap:wrap;gap:6px}' +
    '#se-panel .se-sw{position:relative;width:28px;height:28px;padding:0;border:1px solid #C9D3DC;border-radius:999px;display:flex;align-items:center;justify-content:center;color:#2C3B49;background:#FFFFFF}' +
    '#se-panel .se-sw[aria-checked="true"]{box-shadow:0 0 0 2px #FFFFFF,0 0 0 4px #1F5C9E}' +
    '#se-panel .se-none{width:20px;height:2px;background:#B5474B;transform:rotate(-45deg)}' +
    '#se-panel .se-pick:not([aria-checked="true"]){border:3px solid transparent;background:linear-gradient(#FFFFFF,#FFFFFF) padding-box,conic-gradient(#B5474B,#D9841A,#F2B53A,#2E9150,#2F6DB0,#6B4FA0,#B5474B) border-box}' +
    '#se-panel .se-picker{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px;background:#F7F9FA;border:1px solid #D6DEE5;border-radius:8px}' +
    '#se-panel input[type=color]{width:40px;height:32px;padding:2px;border:1px solid #C9D3DC;border-radius:6px;background:#FFFFFF}' +
    '#se-panel input[type=text]{width:104px;height:32px;padding:0 8px;font-family:\'Atkinson Hyperlegible Mono\',ui-monospace,monospace}' +
    '#se-panel .se-new{font-size:12px;font-weight:700;color:#6B3E00;background:#FFF3DC;border-radius:999px;padding:1px 8px}' +
    '#se-panel .se-err{flex:1 1 100%;font-size:12px;color:#B5474B}' +
    '#se-panel .se-seg{display:flex;flex-wrap:wrap;gap:4px;padding:3px;border:1px solid #C9D3DC;border-radius:10px;align-self:flex-start}' +
    '#se-panel .se-seg button{min-width:40px;height:32px;padding:0 10px;font-size:13px;font-weight:600;color:#2C3B49;background:transparent;border:0;border-radius:7px}' +
    '#se-panel .se-seg button[aria-checked="true"]{color:#FFFFFF;background:#13202D}' +
    '#se-panel .se-step{display:flex;align-items:center;align-self:flex-start;border:1px solid #C9D3DC;border-radius:8px;overflow:hidden}' +
    '#se-panel .se-step .se-ghost{width:36px;border-radius:0;font-size:18px}' +
    '#se-panel .se-val{min-width:60px;text-align:center;font-weight:600}' +
    '#se-panel .se-mixed{margin:0;font-size:13px;color:#6B3E00;background:#FFF3DC;border-radius:6px;padding:6px 8px}' +
    '#se-panel .se-warn{margin:0;display:flex;gap:8px;align-items:flex-start;padding:10px 12px;font-size:13px;color:#6B3E00;background:#FFF3DC;border-radius:8px}' +
    '#se-panel .se-chartsec{gap:10px}' +
    '#se-panel .se-q{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 4px 0 12px;border:1px solid #9AA9B6;border-radius:999px;background:#FFFFFF;color:#4A5866}' +
    '#se-panel .se-q:focus-within{border-color:#1F5C9E;box-shadow:0 0 0 3px #E7F0F9}' +
    '#se-panel .se-q svg{flex:none}' +
    '#se-panel .se-q input{flex:1;min-width:0;min-height:40px;padding:0;border:0;outline:0;background:transparent;font:inherit;font-size:16px;color:#13202D}' +
    '#se-panel .se-q input::placeholder{color:#4A5866}' +
    '#se-panel .se-q input::-webkit-search-cancel-button{display:none}' +
    '#se-panel .se-qclear{flex:none;width:36px;height:36px;padding:0;display:flex;align-items:center;justify-content:center;border:0;border-radius:999px;background:#F2F5F7;color:#2C3B49}' +
    '#se-panel .se-qclear svg{width:16px;height:16px}' +
    '#se-panel .se-q:focus-visible,#se-panel .se-q input:focus-visible{outline:0}' +
    '#se-panel .se-cg{display:flex;flex-direction:column;gap:10px;padding-top:6px;border-top:1px solid #E3E9EE}' +
    '#se-panel .se-cgh{display:flex;align-items:center;gap:8px;width:100%;height:40px;padding:0 6px;font-size:14px;font-weight:700;color:#13202D;background:transparent;border:0;border-radius:8px;text-align:left}' +
    '#se-panel .se-cgh:hover{background:#F2F5F7}' +
    '#se-panel .se-cgn{flex:1 1 auto}' +
    '#se-panel .se-cgh[aria-expanded="true"] .se-chev{transform:rotate(180deg)}' +
    '#se-panel .se-chev{color:#4A5866;flex:none}' +
    '#se-panel .se-cgb{display:flex;flex-direction:column;gap:12px;padding:0 6px 8px}' +
    '#se-panel .se-crow{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px}' +
    '#se-panel .se-crow .se-plabel{flex:1 0 120px;font-weight:600}' +
    '#se-panel .se-crow .se-seg{padding:2px;gap:2px}' +
    '#se-panel .se-crow .se-seg button{min-width:36px;height:30px;padding:0 8px}' +
    '#se-panel .se-crow .se-sw{width:26px;height:26px}' +
    '#se-panel .se-none-found{display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:14px;background:#F2F5F7;border-radius:10px}' +
    '#se-panel .se-none-found span{font-size:13px;color:#2C3B49}' +
    '#se-panel .se-pillbtn{height:36px;padding:0 14px;font-weight:700;color:#13202D;background:#FFFFFF;border:1px solid #C9D3DC;border-radius:999px}' +
    '#se-panel .se-foot{flex:0 0 auto;display:flex;align-items:center;gap:4px;padding:10px 12px;border-top:1px solid #D6DEE5;background:#FFFFFF}' +
    '#se-panel #se-count{margin-right:auto;font-weight:700}' +
    '#se-panel .se-primary{height:36px;padding:0 14px;font-weight:700;color:#FFFFFF;background:#13202D;border:1px solid #13202D;border-radius:8px}' +
    '#se-panel #se-reset:not(:disabled){color:#13202D;border:1px solid #C9D3DC;padding:0 14px}' +
    '#se-panel .se-primary:disabled{color:#8A99A8;background:#F2F5F7;border-color:#E3E9EE;cursor:default}' +
    '#se-panel .se-copy textarea{flex:1 1 auto;min-height:200px;resize:none;font:12px/1.45 \'Atkinson Hyperlegible Mono\',ui-monospace,monospace}' +
    '#se-panel .se-tabs{display:flex;gap:4px;margin:12px 16px 0;padding:3px;border:1px solid #C9D3DC;border-radius:999px}' +
    '#se-panel .se-tab{flex:1;height:36px;font-size:14px;font-weight:600;color:#2C3B49;background:transparent;border:0;border-radius:999px}' +
    '#se-panel .se-tab[aria-selected="true"]{color:#FFFFFF;background:#13202D}' +
    '#se-panel .se-tab:disabled{color:#A9B6C2;cursor:default}' +
    '#se-panel .se-grip{display:block;align-self:center;width:40px;height:4px;margin:8px 0 0;border-radius:999px;background:#C9D3DC}' +
    '#se-panel button:focus-visible,#se-panel select:focus-visible,#se-panel textarea:focus-visible,#se-panel input:focus-visible{outline:3px solid #8DB8E8;outline-offset:2px}' +
    '@media (max-width:760px){' +
      'body.se-on{margin-right:0;padding-bottom:58vh}' +
      '#se-panel{top:auto;left:0;width:auto;height:56vh;border-left:0;border-top:1px solid #D6DEE5;border-radius:16px 16px 0 0;box-shadow:0 -6px 20px rgba(19,32,45,.12)}' +
      '#se-panel .se-ghost,#se-panel .se-primary,#se-panel .se-tab{height:44px}' +
      '#se-panel .se-sw{width:30px;height:30px}' +
      '#se-panel .se-sws{gap:4px}' +
      '#se-panel{overflow-y:auto}' +
      '#se-panel .se-body{flex:0 0 auto;overflow:visible}' +
      '#se-panel .se-foot{position:sticky;bottom:0;margin-top:auto}' +
      '#se-panel .se-scope{margin-top:8px;padding:10px}' +
    '}';

  /* Whether the app has something of its own that its Esc handler (js/init.js) closes. */
  function appCloses() {
    try { if (UI._panelOpen || UI._menuOpen || UI._navOpen) return true; } catch (e) {}
    var some = function (sel, f) { return Array.prototype.some.call(document.querySelectorAll(sel), f); };
    return some('.data-tag', function (x) {
      return !x.classList.contains('is-shut') && (x.classList.contains('is-open') || x.matches(':hover') || x === document.activeElement);
    }) || some('.btn.round', function (x) {   // a round header button showing its name
      return !x.classList.contains('is-shut')
        && Array.prototype.some.call(x.querySelectorAll('.tag-tip'), function (t) { return t.getClientRects().length > 0; });
    });
  }

  function wire() {
    if (!$('se-toggle')) return;
    $('se-toggle').addEventListener('click', toggle);
    // While the panel is open, the app's links and buttons don't act: a click (tap) picks an element.
    document.addEventListener('click', function (e) {
      if (!on || inTool(e.target)) return;
      e.preventDefault(); e.stopPropagation();
      var el = pickable(e.target);
      if (el) pick(el);
    }, true);
    ['submit', 'change', 'input'].forEach(function (type) {
      document.addEventListener(type, function (e) {
        if (on && !inTool(e.target)) { e.stopPropagation(); if (type === 'submit') e.preventDefault(); }
      }, true);
    });
    // Esc closes the panel; never while typing in it, or while one of the bar's lists is open.
    // Read before the app's own Esc handler (js/init.js, added first) closes its things.
    var appHad = false;
    document.addEventListener('keydown', function (e) { appHad = e.key === 'Escape' && appCloses(); }, true);
    document.addEventListener('keydown', function (e) {
      if (!on || e.key !== 'Escape' || e.defaultPrevented) return;
      if (appHad) return;   // the app's own Esc (js/init.js) closes its Word guide, menu or tooltip: the panel stays open
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || ($('staging-bar').contains(e.target) && e.target.id !== 'se-toggle')
          || document.querySelector('#staging-bar .sb-pop:not([hidden])')) return;
      e.preventDefault();
      toggle();
    });
    document.addEventListener('mouseover', function (e) { if (on) hover(pickable(e.target)); }, true);
    var css = document.createElement('style');
    css.textContent = CSS;
    document.head.appendChild(css);
    // The app renders each page again on every switch: changes follow it.
    var t = null;
    new MutationObserver(function (list) {
      if (list.every(function (m) { return inTool(m.target) || m.target === rules; })) return;
      clearTimeout(t); t = setTimeout(function () { applyStyles(); markNotes(); if (sel && !document.contains(sel)) { sel = null; render(); } outline(); }, 30);
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', function () { if (on) render(); });
    applyStyles(); markNotes();
    hookCharts();
    if (!chartsHooked) window.addEventListener('load', hookCharts);   // Chart.js loads after this script
    paintButton();
  }

  window.StagingEdit = { markdown: markdown, data: function () { return clone(data); }, count: count, hooked: function () { return chartsHooked; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
