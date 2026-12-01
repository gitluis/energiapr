/* Staging Edit mode (#183): edit a pull request's text and leave notes on dev.mienergiapr.com, then copy them as one comment.
 * Added to each staging copy at deploy time by tools/make_staging_site.py (inlined after the bar's buttons); never part of the
 * app, so production never has it. Layout and chart settings: #210.
 *
 * Edit on → hovering outlines text; a click edits it in place (links and buttons don't act while Edit is on); Enter, Keep or a
 * click elsewhere keeps it, Esc or Undo undoes it (Keep, Undo and Add a note sit just under the text being edited). Alt-click,
 * or a long press on a phone, adds a note to any element.
 * Each text edit is matched to its English or Spanish entry in the app's text files (I18N.dict, the language on screen):
 * {name} values in the entry come back as {name} in the new text, **bold** comes back as **bold**. Text that matches no
 * entry (bill data, numbers) is kept too, marked as having no entry.
 * Kept in this tab only (sessionStorage 'staging-edit'), apart from the app's saved data; Clear empties it.
 * Plain script, no request, nothing from another site. window.StagingEdit is for tools/check_staging_site.py.
 */
(function () {
  'use strict';
  var STORE = 'staging-edit';
  var on = false, current = null, noteFor = null, pressTimer = null, skipClick = false, hoverEl = null;
  var data = load();
  var originals = new WeakMap();   // each edited element's markup before its first edit

  function load() {
    try { var d = JSON.parse(sessionStorage.getItem(STORE) || 'null'); if (d && d.edits && d.notes) return d; } catch (e) {}
    return { edits: [], notes: [] };
  }
  function save() { try { sessionStorage.setItem(STORE, JSON.stringify(data)); } catch (e) {} }

  function $(id) { return document.getElementById(id); }
  function norm(s) { return String(s).replace(/[\s ]+/g, ' ').trim(); }
  function inBar(el) { return !!(el && el.closest && el.closest('#staging-bar, #se-pop, #se-strip')); }
  function lang() { try { return State.lang; } catch (e) { return document.documentElement.lang || 'en'; } }
  function page() { return location.hash || '#/'; }

  /* An element's text with <strong>/<b> written back as **…**, the way the text files mark bold. */
  function marked(el) {
    var c = el.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll('strong, b'), function (b) { b.replaceWith('**' + b.textContent + '**'); });
    Array.prototype.forEach.call(c.querySelectorAll('br'), function (b) { b.replaceWith(' '); });
    return norm(c.textContent);
  }

  /* ---------- matching text to its entry ---------- */
  var index = {}, sizes = {};
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function entries(l) {
    var dict = {};
    try { dict = I18N.dict[l] || {}; } catch (e) {}
    var size = Object.keys(dict).length;
    if (index[l] && sizes[l] === size) return index[l];   // rebuilt when a text file adds entries
    sizes[l] = size;
    index[l] = Object.keys(dict).filter(function (k) { return typeof dict[k] === 'string'; }).map(function (k) {
      var tpl = norm(dict[k]), names = [];
      var src = esc(tpl).replace(/\\\{(\w+)\\\}/g, function (m, n) { names.push(n); return '(.+?)'; });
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
  function short(s, n) { return s.length <= n ? s : s.slice(0, n - 1) + '…'; }

  /* ---------- editing ---------- */
  function editable(el) {
    if (!el || el === document.body || el === document.documentElement || inBar(el)) return null;
    if (el.closest('svg')) el = el.closest('svg').parentElement;
    if (el.tagName === 'CANVAS' || !norm(el.textContent)) return null;
    // A block holding other blocks is not one text: edit the innermost one under the pointer instead.
    if (el.querySelector('div, p, section, ul, ol, li, table, h1, h2, h3, h4, canvas, input, select, textarea')) return null;
    return el;
  }
  function start(el) {
    finish(true);
    // A text edited before keeps its first match: what's on screen now is the earlier edit, which matches no entry.
    var id = el.getAttribute('data-se-id'), prev = id && data.edits.filter(function (e) { return e.id === id; })[0];
    current = { el: el, before: marked(el), plain: norm(el.textContent), html: el.innerHTML, prev: prev || null };
    el.setAttribute('contenteditable', 'true');
    el.classList.add('se-editing');
    el.focus();
    try { var r = document.createRange(); r.selectNodeContents(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {}
    strip(el);
  }
  /* Keep, Undo and Add a note, just under the text being edited (a phone has no Enter or Esc to hand). */
  function strip(el) {
    var phone = window.matchMedia && matchMedia('(max-width: 760px)').matches;
    var b = document.createElement('div'), r = el.getBoundingClientRect();
    b.id = 'se-strip';
    b.innerHTML = '<button type="button" id="se-keep">' + (phone ? 'Keep' : 'Keep · Enter') + '</button>' +
                  '<button type="button" id="se-undo">' + (phone ? 'Undo' : 'Undo · Esc') + '</button>' +
                  '<button type="button" id="se-addnote">Add a note</button>';
    b.style.top = (r.bottom + window.scrollY + 8) + 'px';
    b.style.left = Math.max(8, Math.min(r.left + window.scrollX, document.documentElement.clientWidth - 300)) + 'px';
    document.body.appendChild(b);
    // mousedown would move the caret out of the text before the click: keep it where it is.
    b.addEventListener('mousedown', function (e) { e.preventDefault(); });
    $('se-keep').onclick = function () { finish(true); };
    $('se-undo').onclick = function () { finish(false); };
    $('se-addnote').onclick = function () { var t = current && current.el; finish(true); if (t) openNote(t); };
  }
  function unstrip() { var b = $('se-strip'); if (b) b.remove(); }
  function finish(keep) {
    if (!current) return;
    var c = current, el = c.el;
    current = null;
    unstrip();
    el.removeAttribute('contenteditable');
    el.classList.remove('se-editing');
    var after = marked(el);
    if (!keep || after === c.before) { if (!keep) el.innerHTML = c.html; return; }
    var l = lang(), item, p = c.prev;
    var found = p ? (p.keys.length ? [{ key: p.keys[0], tpl: p.before, vars: p.vars || [] }] : []) : match(c.before, c.plain, l);
    if (found.length) {
      var tpl = toTemplate(after, found[0].vars);
      item = { keys: p ? p.keys : found.map(function (f) { return f.key; }), lang: p ? p.lang : l, page: page(), before: found[0].tpl,
               after: tpl.text, lost: tpl.lost, vars: found[0].vars };
    } else {
      item = { keys: [], lang: p ? p.lang : l, page: page(), before: p ? p.before : c.before, after: after, lost: [],
               where: p ? p.where : describe(el, c.plain) };
    }
    var id = p ? p.id : item.keys.length ? item.keys.join('|') + '@' + l : item.page + '@' + l + '@' + item.before;
    var prev = data.edits.filter(function (e) { return e.id === id; })[0];
    if (prev) { item.before = prev.before; data.edits.splice(data.edits.indexOf(prev), 1); }
    item.id = id;
    if (item.after !== item.before) data.edits.push(item);
    if (!originals.has(el)) originals.set(el, c.html);   // the wording before its first edit, for Clear
    el.setAttribute('data-se-id', id);
    el.classList.add('se-changed');
    save(); paint();
  }

  /* ---------- notes ---------- */
  /* A note on an icon's or chart label's SVG part belongs to the element holding the SVG. */
  function noteTarget(el) { return el.closest && el.closest('svg') ? el.closest('svg').parentElement : el; }
  function openNote(el) {
    finish(true);
    popup('<label for="se-note">Note on ' + escapeText(describe(el)) + '</label>' +
          '<textarea id="se-note" rows="3"></textarea>' +
          '<span class="se-row"><button type="button" id="se-save">Add note</button><button type="button" id="se-cancel">Cancel</button></span>');
    noteFor = el;   // after popup(), which clears it
    $('se-note').focus();
    $('se-save').onclick = function () {
      var text = norm($('se-note').value);
      if (text) { data.notes.push({ page: page(), lang: lang(), where: describe(noteFor), text: text }); noteFor.classList.add('se-noted'); save(); paint(); }
      closePop();
    };
    $('se-cancel').onclick = closePop;
  }
  function escapeText(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function popup(inner) {
    closePop();
    var p = document.createElement('div');
    p.id = 'se-pop';
    p.setAttribute('role', 'dialog');
    p.innerHTML = inner;
    document.body.appendChild(p);
  }
  function closePop() { var p = $('se-pop'); if (p) p.remove(); noteFor = null; }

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
      out.push('**Text with no entry** (' + loose.length + ', from the bills or worked out on the page)', '');
      loose.forEach(function (e) { out.push('- `' + e.page + '` · ' + e.lang.toUpperCase() + ' · ' + e.where + ': "' + e.before + '" → "' + e.after + '"'); });
      out.push('');
    }
    if (data.notes.length) {
      out.push('**Notes** (' + data.notes.length + ')', '');
      data.notes.forEach(function (n, i) { out.push((i + 1) + '. `' + n.page + '` · ' + n.lang.toUpperCase() + ' · ' + n.where + ': ' + n.text); });
      out.push('');
    }
    if (!data.edits.length && !data.notes.length) out.push('_No edits or notes._', '');
    // The site can be in English or Spanish while you edit, and each edit goes to the language on screen.
    out.push('**Before applying:** check each edit\u2019s Language. If an English (EN) edit looks meant for the Spanish text, ' +
             'or a Spanish (ES) edit for the English, don\u2019t apply it: flag it in a reply here.');
    return out.join('\n');
  }
  function copy() {
    finish(true);
    var text = markdown();
    var show = function (copied) {
      popup('<label for="se-out">' + (copied ? 'Copied. Paste it as a comment on the PR.' : 'Copy this and paste it as a comment on the PR.') + '</label>' +
            '<textarea id="se-out" rows="10" readonly></textarea><span class="se-row"><button type="button" id="se-cancel">Close</button></span>');
      $('se-out').value = text;
      $('se-out').select();
      $('se-cancel').onclick = closePop;
    };
    try { navigator.clipboard.writeText(text).then(function () { show(true); }, function () { show(false); }); } catch (e) { show(false); }
  }

  /* ---------- the bar ---------- */
  function paint() {
    var n = data.edits.length + data.notes.length, btn = $('se-toggle');
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    var tip = on ? 'Close edit panel' : 'Open edit panel';
    btn.setAttribute('aria-label', tip); btn.setAttribute('data-tip', tip);
    btn.querySelector('.se-tlabel').textContent = tip;   // shown on a phone, beside the icon
    $('se-count').textContent = n === 0 ? 'No changes yet' : n === 1 ? '1 change' : n + ' changes';
    $('se-tools').hidden = !on;
    $('se-copy').disabled = $('se-clear').disabled = n === 0;
    document.body.classList.toggle('se-on', on);
  }
  function toggle() {
    on = !on;
    if (!on) { finish(true); closePop(); hover(null); }
    paint();
  }
  function hover(el) {
    if (hoverEl) hoverEl.classList.remove('se-hover');
    hoverEl = el;
    if (el) el.classList.add('se-hover');
  }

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
    $('se-copy').addEventListener('click', copy);
    $('se-clear').addEventListener('click', function () {
      finish(false); data = { edits: [], notes: [] }; save(); paint();
      Array.prototype.forEach.call(document.querySelectorAll('.se-changed, .se-noted'), function (el) {
        if (originals.has(el)) { el.innerHTML = originals.get(el); originals.delete(el); }   // the text goes back as well
        el.classList.remove('se-changed', 'se-noted'); el.removeAttribute('data-se-id');
      });
    });
    // While Edit is on, the app's links and buttons don't act: a click edits text, Alt-click adds a note.
    document.addEventListener('click', function (e) {
      if (!on || inBar(e.target)) return;
      if (current && current.el.contains(e.target)) return;
      e.preventDefault(); e.stopPropagation();
      if (skipClick) { skipClick = false; return; }
      if (e.altKey) { if (e.target !== document.body) openNote(noteTarget(e.target)); return; }
      var el = editable(e.target);
      if (el) start(el); else finish(true);
    }, true);
    ['submit', 'change', 'input'].forEach(function (type) {
      document.addEventListener(type, function (e) {
        if (on && !inBar(e.target) && !(current && current.el.contains(e.target))) { e.stopPropagation(); if (type === 'submit') e.preventDefault(); }
      }, true);
    });
    // Esc closes a note or the copy box first, then turns Edit off; while text is being edited it undoes that edit.
    // Read before the app's own Esc handler (js/init.js, added first) closes its things.
    var appHad = false;
    document.addEventListener('keydown', function (e) { appHad = e.key === 'Escape' && appCloses(); }, true);
    document.addEventListener('keydown', function (e) {
      if (current || !on || e.key !== 'Escape' || e.defaultPrevented) return;   // an Esc that just undid a text edit stops there
      var pop = $('se-pop');
      if (pop && (pop.contains(e.target) || e.target === document.body)) { e.preventDefault(); closePop(); return; }   // a note or the copy box, even while typing in it
      if (appHad) return;   // the app's own Esc (js/init.js) closes its Word guide, menu or tooltip: Edit stays on
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || (inBar(e.target) && e.target.id !== 'se-toggle')
          || document.querySelector('#staging-bar .sb-pop:not([hidden])')) return;
      e.preventDefault();
      if ($('se-pop')) closePop(); else toggle();
    });
    document.addEventListener('keydown', function (e) {
      if (!current) return;
      if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(true); }
    }, true);
    document.addEventListener('mouseover', function (e) { if (on && !current) hover(editable(e.target)); }, true);
    // A long press on a phone adds a note.
    document.addEventListener('touchstart', function (e) {
      if (!on || inBar(e.target)) return;
      var t = noteTarget(e.target);
      skipClick = false;   // a long press often fires no click, so the flag must not wait for the next tap
      pressTimer = setTimeout(function () { skipClick = true; openNote(t); }, 600);
    }, { capture: true, passive: true });
    ['touchend', 'touchmove', 'touchcancel'].forEach(function (type) {
      document.addEventListener(type, function () { clearTimeout(pressTimer); }, { capture: true, passive: true });
    });
    var css = document.createElement('style');
    css.textContent =
      'body.se-on .se-hover{outline:2px dashed #1F5C9E;outline-offset:2px;cursor:text}' +
      '.se-editing{outline:2px solid #1F5C9E!important;outline-offset:2px;background:#FFFFFF}' +
      '.se-changed{background:#FFF3C4}' +
      '.se-noted{box-shadow:0 0 0 2px #F4C77A}' +
      '#se-pop{position:fixed;z-index:2147483647;left:50%;bottom:16px;transform:translateX(-50%);width:min(560px,calc(100% - 24px));' +
      'display:flex;flex-direction:column;gap:8px;padding:14px;background:#13202D;color:#FFFFFF;border-radius:12px;' +
      'box-shadow:0 8px 24px rgba(0,0,0,.25);font:14px/1.4 system-ui,sans-serif}' +
      '#se-pop label{font-weight:700}' +
      '#se-pop textarea{font:13px/1.4 ui-monospace,monospace;padding:8px;border:0;border-radius:8px;resize:vertical}' +
      '#se-pop .se-row{display:flex;gap:8px}' +
      '#se-pop button{height:36px;padding:0 14px;border:0;border-radius:8px;font:inherit;font-weight:700;background:#FFFFFF;color:#13202D}' +
      '#se-strip{position:absolute;z-index:2147483646;display:flex;flex-wrap:wrap;gap:6px;font:13px/1.2 system-ui,sans-serif}' +
      '#se-strip button{height:32px;padding:0 12px;border:1px solid #C3CDD6;border-radius:8px;font:inherit;font-weight:700;background:#FFFFFF;color:#13202D;cursor:pointer}' +
      '#se-strip #se-keep{background:#1F5C9E;border-color:#1F5C9E;color:#FFFFFF}';
    document.head.appendChild(css);
    paint();
  }

  window.StagingEdit = { markdown: markdown, data: function () { return JSON.parse(JSON.stringify(data)); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
