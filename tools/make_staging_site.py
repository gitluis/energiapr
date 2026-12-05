#!/usr/bin/env python3
"""Finishes the staging site, dev.mienergiapr.com (#183, #225), after deploy-staging.yml has copied the app files of every
commit it needs into BUILDS/<commit>/ (tools/collect_app_files.sh, 7-character commit) and master's into a folder of its own:

- SITE/pr-<N>/<commit>/ for each of an open pull request's last 5 commits, newest first. A commit that changes the app gets
  its own build; one that doesn't (a "Set PR number" or CHANGELOG-only commit, say) gets a copy of the app it shares: the
  newest older commit of the pull request that changes the app, or master as Live has it when none does (a pull request with
  no app change). Each copy's <html> tag gets the commit you picked (data-commit) and the PR number (data-pr, when the commit
  didn't set it yet), so the footer reads "Staging · PR #N · abc1234", that commit, even when it changes no
  app files (so /review-qa finds the pull request's latest commit). A copy whose app code is older than that label
  ("Preview · PR #N", or just the version) gets a few lines before js/init.js that set it (#259);
- right after <body> in each copy, the staging bar: an All PRs button back to the start page (a house icon; on a phone, a
  row of its own with its words; #274); a PR box you can type in (a number matches the start of PR numbers, a
  word matches titles) listing every open pull request, lowest number first, with Ready or Draft (soft blue), a pull
  request with no app change greyed (#273); a Commit
  list of the pull request's last 5 commits, greyed when they change no app files, the latest marked "behind · N" or
  "conflicts" when it isn't up to date with master, then, under a line, Live (master as production has it, with a green
  Live pill); a blue note when the commit shown changes no app files, saying which app it is and what the commit (or, in
  a pull request with no app change, the pull request) changes instead, with a link to it on GitHub (#261); and the Edit
  panel (tools/staging_edit.js, inlined), greyed
  out on Live and left out on a pull request with no app change; on a phone, while the panel is open, the bar shows only
  its button (#275). On Live the PR box shows its placeholder. Every switch keeps the page
  you're on (#/consumption stays #/consumption);
- SITE/pr-<N>/live/: a copy of master (--live), one per pull request so its bar knows which pull request you came from; its
  <html> tag gets data-commit and data-live, so the footer reads "Staging · Live · abc1234";
- SITE/pr-<N>/index.html: sends you to that pull request's newest commit that changes the app (its latest, when none does);
- SITE/index.html, the start page: the same bar with nothing chosen (All PRs marked as the page you're on), and a card per
  pull request: its number (a link to it on GitHub), Ready or Draft, its title (opening it on staging), the first
  paragraph of its description's Summary, and the issues it closes (#272);
- SITE/favicon.ico and SITE/icons/: master's icon files (#232), linked from the start page and the redirect pages, and what a
  browser asks for at the site root when a copy from a branch older than the icons (#227) links none.

The bar is added here, at deploy time, never in the repository: the app's own code doesn't change and production never has it.
Input on stdin: a JSON array of the open pull requests, each {"number", "title", "draft", "updated" (ISO 8601), "url" (on
GitHub), "summary" (plain text, or ""), "closes" (issue numbers), "app"
(whether the pull request changes app files), "files" (when it doesn't: the files it changes), "behind" (commits behind
master, or null), "conflict" (true, false or null: not known yet), "commits": [{"sha" (40 characters), "message", "date",
"app", "same" (for a commit with no app change: the 40-character commit whose app it shows, or null for production's, Live),
"files" (for a commit with no app change in a pull request that changes the app: the files it changes)}, ...] newest first,
at most 5}. Without "files" (a list from before #261), the blue note has its first line only; without "url", "summary" or
"closes" (a list from before #272), a card links to the pull request by its number and shows no summary or Closes line. Plain HTML, CSS and a few lines
of script; no request at runtime, nothing from another site; the note's links open GitHub in a new tab.

  python3 tools/make_staging_site.py SITE --builds DIR --live DIR --live-sha SHA [--live-message TEXT] < prs.json
"""
import argparse
import base64
import datetime
import hashlib
import html
import json
import os
import re
import shutil
import sys

KEEP = 5   # commits listed per pull request

STYLE = """<style>
#staging-bar{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 16px 12px;background:#F2F5F7;color:#13202D;
  font:14px/1.3 'Atkinson Hyperlegible Next',system-ui,sans-serif}
#staging-bar::after{content:"";position:absolute;left:0;right:0;bottom:0;height:4px;background:#1F5C9E}
#staging-bar *{box-sizing:border-box}
#staging-bar label,#staging-bar .sb-word{font-weight:700}
#staging-bar #sb-home{flex:0 0 auto;display:flex;align-items:center;justify-content:center;gap:8px;width:36px;height:36px;padding:0;
  color:#1F5C9E;background:#FFFFFF;border:1px solid #C3CDD6;border-radius:8px;text-decoration:none;font-weight:700}
#staging-bar #sb-home[href]:hover{background:#F2F5F7}
#staging-bar #sb-home[aria-current]{border-color:#1F5C9E;cursor:default}
#staging-bar #sb-home .sb-phone{color:#13202D}
#staging-bar .sb-field{order:1;position:relative;display:flex;align-items:center;gap:8px;min-width:0}
#staging-bar .sb-box{position:relative;display:flex;align-items:center;width:400px;min-width:0}
#staging-bar .sb-box > label{position:absolute;left:11px;top:0;bottom:0;z-index:1;display:flex;align-items:center;pointer-events:none}
#staging-bar #staging-pr{width:100%;min-width:0;height:36px;padding:0 34px 0 40px;font:inherit;color:#13202D;background:#FFFFFF;
  border:1px solid #C3CDD6;border-radius:8px;text-overflow:ellipsis}
#staging-bar #staging-pr::placeholder{color:#6B7A88}
#staging-bar.sb-has-pr #staging-pr,#staging-bar #staging-pr[aria-expanded="true"]{border-color:#1F5C9E}
#staging-bar .sb-noapp #staging-pr{color:#6B7A88}
#staging-bar .sb-chev{position:absolute;right:2px;top:2px;bottom:2px;width:30px;display:flex;align-items:center;justify-content:center;
  padding:0;color:#4A5866;background:transparent;border:0;border-radius:6px;cursor:pointer}
#staging-bar .sb-pop{position:absolute;z-index:1000;top:calc(100% + 6px);left:0;display:flex;flex-direction:column;background:#FFFFFF;
  border:1px solid #C3CDD6;border-radius:10px;box-shadow:0 6px 20px rgba(19,32,45,.16);overflow:hidden}
#staging-bar .sb-pop[hidden]{display:none}
#staging-bar #staging-prs{width:540px}
#staging-bar #staging-commits{width:460px}
#staging-bar .sb-head{padding:8px 12px;font-size:12px;color:#4A5866;border-bottom:1px solid #E3E9EE}
#staging-bar .sb-list{max-height:330px;overflow-y:auto}
#staging-bar .sb-row{display:flex;align-items:center;gap:10px;min-height:38px;padding:6px 12px;font-size:14px;color:#13202D;
  text-decoration:none;cursor:pointer}
#staging-bar .sb-row:hover,#staging-bar .sb-row.sb-hi,#staging-bar .sb-row:focus{background:#E8F0F9;outline:none}
#staging-bar .sb-row.sb-grey{color:#6B7A88}
#staging-bar .sb-num,#staging-bar .sb-sha{flex:0 0 auto;font-family:'Atkinson Hyperlegible Mono',ui-monospace,monospace}
#staging-bar .sb-num{min-width:40px}
#staging-bar .sb-sha{font-weight:700}
#staging-bar .sb-num b{color:#1F5C9E}
#staging-bar .sb-title,#staging-bar .sb-msg{flex:1 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#staging-bar .sb-title mark{font-weight:700;color:#13202D;background:#FFF1D2;border-radius:3px}
#staging-bar .sb-when{flex:0 0 auto;font-size:12px;color:#4A5866}
#staging-bar .sb-tick{flex:0 0 auto;width:16px;display:flex;color:#1F5C9E}
#staging-bar .sb-pill{flex:0 0 auto;font-size:12px;font-weight:600;border-radius:999px;padding:0 7px;white-space:nowrap;border:1px solid}
#staging-bar .sb-none{margin:0;padding:14px 12px;font-size:14px;color:#4A5866}
.sb-ready{color:#1E6B3F;background:#EEF8F1;border-color:#6DB58A !important}
.sb-draft{color:#173F66;background:#E7F0F9;border-color:#7FA6D1 !important}
.sb-latest{color:#1F5C9E;background:#FFFFFF;border-color:#9DBBDC !important}
.sb-behind{color:#7A4B00;background:#FFF4DE;border-color:#C98A1F !important}
.sb-conflict{color:#8E1F1F;background:#FDECEC;border-color:#D46A6A !important}
#staging-bar .sb-commits{order:1;display:flex;align-items:center;gap:8px;min-width:0}
#staging-bar .sb-cfield{position:relative;display:flex;align-items:center;gap:8px;min-width:0;flex:0 1 auto}
#staging-bar #staging-commit{display:flex;align-items:center;gap:8px;width:360px;min-width:0;height:36px;padding:0 8px 0 10px;font:inherit;
  text-align:left;color:#13202D;background:#FFFFFF;border:1px solid #1F5C9E;border-radius:8px;cursor:pointer}
#staging-bar #staging-commit > svg{flex:0 0 auto;margin-left:auto;color:#4A5866}
#staging-bar #staging-commit.sb-grey .sb-sha,#staging-bar #staging-commit.sb-grey .sb-msg{color:#6B7A88}
#staging-bar button{font:inherit;font-weight:700;color:#13202D;background:#FFFFFF;border:1px solid #C3CDD6;border-radius:8px;cursor:pointer}
#staging-bar button:disabled{color:#8A99A8;cursor:default}
#staging-bar .sb-livepill{flex:0 0 auto;display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;color:#1D5E33;
  background:#E5F4EA;border-radius:999px;padding:1px 8px 1px 7px;white-space:nowrap}
#staging-bar .sb-livepill::before{content:"";width:7px;height:7px;border-radius:999px;background:#2E9150}
#staging-bar .sb-sep{display:block;height:1px;margin:2px 0;background:#D6DEE5}
#staging-bar #se-toggle{order:1;position:relative;margin-left:auto;width:36px;height:36px;padding:0;display:flex;align-items:center;
  justify-content:center;color:#1F5C9E;background:#FFFFFF;border:1px solid #C3CDD6}
#staging-bar #se-toggle:disabled{color:#A9B6C2;background:#FFFFFF;border-color:#C3CDD6}
#staging-bar .se-tlabel{display:none}
#staging-bar #se-toggle[aria-pressed="true"] .se-arrow-x{transform:translate(13.5px,0) scale(-1,1)}
#staging-bar #se-toggle[aria-pressed="true"] .se-arrow-y{transform:translate(0,13.5px) scale(1,-1)}
@media (hover:hover){
  #staging-bar #se-toggle:not(:disabled):hover{background:#F2F5F7}
  #staging-bar #se-toggle:hover::after{content:attr(data-tip);position:absolute;z-index:1001;top:calc(100% + 6px);right:0;padding:4px 8px;
    font-size:12px;font-weight:600;line-height:1.3;white-space:nowrap;color:#FFFFFF;background:#13202D;border-radius:6px;pointer-events:none}
}
#staging-bar .sb-note{order:3;flex:1 1 100%;display:flex;align-items:flex-start;gap:8px;margin:0;padding:8px 10px;font-size:13px;
  color:#13202D;background:#FFFFFF;border:1px dashed #1F5C9E;border-radius:8px}
#staging-bar .sb-note > svg{flex:0 0 auto;margin-top:1px;color:#1F5C9E}
#staging-bar .sb-note-text{display:flex;flex-direction:column;gap:4px;min-width:0}
#staging-bar .sb-changes{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:6px;row-gap:2px}
#staging-bar .sb-area{text-decoration:underline dotted #6B7A88;text-underline-offset:3px;cursor:help}
#staging-bar .sb-gh{display:inline-flex;align-items:center;gap:4px;margin-left:4px;font-weight:700;color:#1F5C9E;text-underline-offset:3px}
#staging-bar .sb-gh svg{flex:0 0 auto}
#staging-bar select:focus-visible,#staging-bar a:focus-visible,#staging-bar button:focus-visible,#staging-bar input:focus-visible{outline:3px solid #8DB8E8;outline-offset:2px}
#staging-bar .sb-phone{display:none}
@media (max-width:760px){
  #staging-bar{padding:10px 12px 14px}
  #staging-bar .sb-field{flex:1 1 100%}
  #staging-bar .sb-box{width:auto;flex:1 1 auto}
  #staging-bar #staging-pr,#staging-bar #staging-commit{height:44px}
  #staging-bar #se-toggle{width:44px;height:44px}
  #staging-bar .sb-commits{order:2;flex:1 1 100%}
  #staging-bar .sb-cfield{flex:1 1 auto}
  #staging-bar #staging-commit{width:auto;flex:1 1 auto;font-size:13px}
  #staging-bar #staging-commit .sb-msg:not(.sb-keep){display:none}
  #staging-bar #se-toggle{order:3;flex:1 1 100%;width:auto;margin-left:0;gap:8px;padding:0 12px;font-size:14px}
  #staging-bar #se-toggle .se-tlabel{display:inline;color:#13202D}
  #staging-bar #se-toggle:disabled .se-tlabel{color:#8A99A8}
  #staging-bar .sb-pop{position:fixed;top:auto;left:12px;right:12px;width:auto !important}
  #staging-bar .sb-list{max-height:300px}
  #staging-bar .sb-row{min-height:44px}
  #staging-bar .sb-desk{display:none}
  #staging-bar .sb-phone{display:inline}
  #staging-bar #sb-home{flex:1 1 100%;width:auto;height:44px;padding:0 12px;font-size:14px}
  body.se-on #staging-bar > :not(#se-toggle){display:none}
}
</style>"""

# The bar's script: the PR box (filter, keys, pick) and the Commit list (open, keys), plus the page kept on every link.
SCRIPT = """<script>
(function () {
  var bar = document.getElementById('staging-bar');
  var data = JSON.parse(document.getElementById('staging-data').textContent);
  var input = document.getElementById('staging-pr'), pop = document.getElementById('staging-prs');
  var list = pop.querySelector('.sb-list'), head = pop.querySelector('.sb-head');
  var phone = window.matchMedia ? matchMedia('(max-width: 760px)') : null;
  var rows = [], hi = 0, open = false;
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/\\u2019/g, "'"); }
  function label(p) { return phone && phone.matches ? '#' + p.n : '#' + p.n + ' \\u00b7 ' + p.t; }
  function closed() { input.value = data.pr && !data.live ? label(data.prs.filter(function (p) { return p.n === data.pr; })[0]) : ''; }
  function go(n) { location.href = '/pr-' + n + '/' + location.hash; }
  function search(q) {
    var raw = q.trim().replace(/^#/, '');
    if (!raw) return data.prs.map(function (p) { return { p: p }; });
    if (/^\\d+$/.test(raw)) return data.prs.filter(function (p) { return String(p.n).indexOf(raw) === 0; }).map(function (p) { return { p: p, num: raw.length }; });
    var n = norm(raw);
    return data.prs.map(function (p) { return { p: p, at: norm(p.t).indexOf(n), len: raw.length }; }).filter(function (m) { return m.at >= 0; });
  }
  function pill(p) { return p.d ? '<span class="sb-pill sb-draft">Draft</span>' : '<span class="sb-pill sb-ready">Ready</span>'; }
  function draw() {
    var q = input.value;
    rows = search(open ? q : '');
    if (hi >= rows.length) hi = Math.max(rows.length - 1, 0);
    head.textContent = !q.trim() ? rows.length + ' open PRs \\u00b7 lowest number first' : rows.length === 1 ? '1 match' : rows.length + ' matches';
    list.innerHTML = rows.length ? rows.map(function (m, i) {
      var p = m.p, num = String(p.n), t = p.t;
      var numHtml = m.num ? '<b>' + num.slice(0, m.num) + '</b>' + num.slice(m.num) : num;
      var tHtml = m.at >= 0 && m.len ? esc(t.slice(0, m.at)) + '<mark>' + esc(t.slice(m.at, m.at + m.len)) + '</mark>' + esc(t.slice(m.at + m.len)) : esc(t);
      return '<div class="sb-row' + (p.a ? '' : ' sb-grey') + (i === hi ? ' sb-hi' : '') + '" role="option" id="sb-pr-' + p.n + '" data-n="' + p.n +
        '" aria-selected="' + (i === hi) + '"' + (p.a ? '' : ' title="No app change in this PR: it shows the app as Live has it"') + '>' +
        '<span class="sb-num">#' + numHtml + '</span><span class="sb-title">' + tHtml + '</span>' + pill(p) +
        '<span class="sb-tick">' + (p.n === data.pr && !data.live ? '<svg role="img" aria-label="Showing now" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>' : '') + '</span></div>';
    }).join('') : '<p class="sb-none">No open PR matches \\u201c' + esc(q.trim()) + '\\u201d. Try its number.</p>';
    input.setAttribute('aria-activedescendant', rows[hi] ? 'sb-pr-' + rows[hi].p.n : '');
    var r = list.querySelector('.sb-hi');
    if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' });
  }
  function show(yes) {
    open = yes;
    pop.hidden = !yes;
    input.setAttribute('aria-expanded', yes ? 'true' : 'false');
    if (yes) { closeCommits(); place(pop, input); }
  }
  // On a phone the lists are fixed under the field, full width.
  function place(el, under) {
    if (!(phone && phone.matches)) { el.style.top = ''; return; }
    el.style.top = (under.getBoundingClientRect().bottom + 6) + 'px';
  }
  input.addEventListener('focus', function () {
    input.value = '';
    var at = 0; data.prs.forEach(function (p, i) { if (p.n === data.pr) at = i; });
    hi = at; show(true); draw();
  });
  input.addEventListener('input', function () { hi = 0; if (!open) show(true); draw(); });
  input.addEventListener('blur', function () { show(false); closed(); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) show(true); hi = Math.min(hi + 1, rows.length - 1); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(hi - 1, 0); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (open && rows[hi]) go(rows[hi].p.n); }
    else if (e.key === 'Escape') { show(false); closed(); input.blur(); }
  });
  list.addEventListener('mousedown', function (e) {
    var r = e.target.closest('.sb-row'); if (!r) return;
    e.preventDefault(); go(r.getAttribute('data-n'));
  });
  list.addEventListener('mousemove', function (e) {
    var r = e.target.closest('.sb-row'); if (!r) return;
    var i = Array.prototype.indexOf.call(list.children, r);
    if (i !== hi) { hi = i; draw(); }
  });
  document.getElementById('staging-chev').addEventListener('mousedown', function (e) {
    e.preventDefault();
    if (open) { input.blur(); } else { input.focus(); }
  });
  closed();
  if (phone && phone.addEventListener) phone.addEventListener('change', function () { if (!open) closed(); });

  // The Commit list: a button and the PR's last 5 commits as links.
  var cbtn = document.getElementById('staging-commit'), cpop = document.getElementById('staging-commits');
  function closeCommits() { if (cbtn) { cpop.hidden = true; cbtn.setAttribute('aria-expanded', 'false'); } }
  if (cbtn) {
    var links = cpop.querySelectorAll('a');
    cbtn.addEventListener('click', function () {
      var opening = cpop.hidden;
      closeCommits();
      if (opening) { cpop.hidden = false; cbtn.setAttribute('aria-expanded', 'true'); place(cpop, cbtn); (cpop.querySelector('[aria-current]') || links[0]).focus(); }
    });
    cpop.addEventListener('keydown', function (e) {
      var i = Array.prototype.indexOf.call(links, document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); links[Math.min(i + 1, links.length - 1)].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); links[Math.max(i - 1, 0)].focus(); }
      else if (e.key === 'Escape') { closeCommits(); cbtn.focus(); }
    });
    cbtn.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); if (cpop.hidden) cbtn.click(); } });
    document.addEventListener('mousedown', function (e) { if (!cpop.hidden && !e.target.closest('#staging-commits, #staging-commit')) closeCommits(); });
    cpop.addEventListener('focusout', function (e) { if (!e.relatedTarget || !e.relatedTarget.closest('#staging-commits, #staging-commit')) closeCommits(); });
  }

  // Every link in the bar keeps the page you're on (#/consumption stays #/consumption).
  function keepPage() {
    Array.prototype.forEach.call(bar.querySelectorAll('a[href^="/"]:not(#sb-home)'), function (a) { a.href = a.getAttribute('href').split('#')[0] + location.hash; });
  }
  keepPage();
  window.addEventListener('hashchange', keepPage);
})();
</script>"""

# The Edit panel button (#244): icon only on a desktop; on a phone, its own row with the icon and its words. A panel edge with an arrow out of it when off (open), back toward it when on (close; flipped in CSS).
# The panel opens from the right on a desktop (edge on the right) and from the bottom on a phone (edge at the bottom).
_PANEL = ('<svg aria-hidden="true" class="{cls}" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" '
          'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="{edge}"/><path class="{arrow}" d="{d}"/></svg>')
PANEL_ICON = (_PANEL.format(cls="sb-desk", edge="M13.5 2.5v11", arrow="se-arrow-x", d="M11 8H2.5M5.5 5 2.5 8l3 3")
              + _PANEL.format(cls="sb-phone", edge="M2.5 13.5h11", arrow="se-arrow-y", d="M8 11V2.5M5 5.5 8 2.5l3 3"))
CHEVRON = ('<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
           'stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>')
TICK = ('<svg role="img" aria-label="Showing now" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" '
        'stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>')
INFO = ('<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
        'stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>')

HOUSE = ('<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
         'stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.8V20h13V9.8"/>'
         '<path d="M10 20v-5.5h4V20"/></svg>')

EXTERNAL = ('<svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" '
            'stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4 11 13"/>'
            '<path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>')

# What a commit with no app change changes, in plain areas, always in this order (#261). index.html alone is a "Set PR number"
# commit: in a pull request that changes the app, nothing else in the app files comes without counting as an app change.
AREAS = [("PR number", r"^index\.html$"), ("Docs", r"^(README|CONTRIBUTING|CLAUDE)\.md$|^docs/"), ("Skills", r"^\.claude/"),
         ("Workflows", r"^\.github/workflows/"), ("Templates", r"^\.github/"), ("Tools", r"^tools/"), ("Samples", r"^samples/"),
         ("Design images", r"^design-images/"), ("Changelog", r"^CHANGELOG\.md$")]
REPO = os.environ.get("REPO") or "gitluis/energiapr"


with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "staging_edit.js"), encoding="utf-8") as _f:
    EDIT_JS = _f.read()
if "</script" in EDIT_JS.lower():
    sys.exit("staging_edit.js must not contain </script")


def first_line(text):
    return text.split("\n", 1)[0].strip()


def day(iso):
    """'Nov 23', the day in Puerto Rico (UTC−4) of an ISO 8601 time."""
    try:
        t = datetime.datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except (ValueError, AttributeError):
        return ""
    t = t.astimezone(datetime.timezone(datetime.timedelta(hours=-4)))
    return t.strftime("%b ") + str(t.day)


def landing(pr):
    """Where a pull request opens: its newest commit that changes the app, or its latest when none does."""
    return next((c for c in pr["commits"] if c["app"]), pr["commits"][0])


def pill(pr):
    """Ready or Draft; a pull request with no app change gets its own too, greyed by its card or row (#273)."""
    return '<span class="sb-pill sb-draft">Draft</span>' if pr["draft"] else '<span class="sb-pill sb-ready">Ready</span>'


def sync_pill(pr):
    """For the latest commit: behind · N, or conflicts; nothing when it's up to date (or GitHub hasn't worked it out yet)."""
    behind = pr.get("behind") or 0
    if pr.get("conflict"):
        tip = "Merging master into this commit would conflict" + (f"; {behind} commits behind master" if behind else "") + "."
        text = f"conflicts · behind {behind}" if behind else "conflicts"
        return f'<span class="sb-pill sb-conflict" title="{html.escape(tip)}">{text}</span>'
    if behind:
        return f'<span class="sb-pill sb-behind" title="{behind} commit{"s" if behind != 1 else ""} behind master.">behind · {behind}</span>'
    return ""


def areas(files):
    """[(area, its files)], in AREAS's order, then Other for anything left."""
    left, out = list(files), []
    for name, rx in AREAS:
        hit = [f for f in left if re.search(rx, f)]
        if hit:
            out.append((name, hit))
            left = [f for f in left if f not in hit]
    if left:
        out.append(("Other", left))
    return out


def changes_line(label, files, href, desk, phone):
    """The note's second line (#261): what changed, each area naming its files on hover, and a link to GitHub."""
    spans = []
    found = areas(files)
    for i, (name, hit) in enumerate(found):
        sep = "," if i < len(found) - 1 else ""
        spans.append(f'<span class="sb-area" title="{html.escape(chr(10).join(hit))}">{name}</span>{sep}')
    return (f'<span class="sb-changes"><b>{label}</b>{"".join(f"<span>{s}</span>" for s in spans)}'
            f'<a class="sb-gh" href="{href}" target="_blank" rel="noopener"><span class="sb-desk">{desk}</span>'
            f'<span class="sb-phone">{phone}</span>{EXTERNAL}</a></span>')


def note(pr, shown, live):
    """The blue note on a commit with no app change (#261): which app this is, and what the commit or the PR changes instead."""
    sha, live_sha = shown["sha"][:7], live["sha"][:7]
    same = (shown.get("same") or "")[:7]
    if not pr["app"]:
        text = f"This PR doesn’t change app files. The app is the same as production, live at {live_sha}."
        files, label = pr.get("files"), "Changes:"
        href, desk, phone = f"https://github.com/{REPO}/pull/{pr['number']}/files", "Files changed", "Files"
    else:
        text = (f"Commit {sha} doesn’t change app files. The app is the same as the last app change, commit {same}." if same
                else f"Commit {sha} doesn’t change app files. The app is the same as production, live at {live_sha}.")
        files, label = shown.get("files"), "This commit changes:"
        href, desk, phone = f"https://github.com/{REPO}/commit/{shown['sha']}", "View commit", "Commit"
    # No file list (a prs.json from before #261): the first line alone.
    second = changes_line(label, files, href, desk, phone) if files else ""
    return (f'<p class="sb-note" role="status">{INFO}<span class="sb-note-text"><span>{html.escape(text)}</span>{second}</span></p>')


def json_for_script(obj):
    return json.dumps(obj, ensure_ascii=False).replace("<", "\\u003c")


def bar(prs, pr=None, commit=None, live=None):
    """The staging bar. pr and commit: what this copy shows (commit None on the start page and on Live)."""
    on_live = pr is not None and commit is None
    classes = ["sb-has-pr"] if pr and not on_live else []   # on Live the PR box shows its placeholder, in grey
    data = {"pr": pr["number"] if pr else None, "live": on_live,
            "prs": [{"n": p["number"], "t": p["title"], "d": bool(p["draft"]), "a": bool(p["app"])} for p in prs]}
    parts = [STYLE, f'<div id="staging-bar" class="{" ".join(classes)}" role="region" aria-label="Staging">',
             f'<script type="application/json" id="staging-data">{json_for_script(data)}</script>']
    # All PRs (#274): back to the start page; on the start page itself, marked as the page you're on and not a link.
    home = f'{HOUSE}<span class="sb-phone">All PRs</span>'
    if pr:
        parts.append(f'<a id="sb-home" href="/" aria-label="All PRs: staging start page" title="All PRs: staging start page">{home}</a>')
    else:
        parts.append(f'<a id="sb-home" aria-current="page" aria-label="All PRs: staging start page (you’re here)" '
                     f'title="All PRs: staging start page">{home}</a>')
    noapp = " sb-noapp" if pr and not pr["app"] else ""
    title = f' title="#{pr["number"]} · {html.escape(pr["title"])}"' if pr and not on_live else ""
    parts.append(f'<span class="sb-field{noapp}"><span class="sb-box"><label for="staging-pr">PR</label>'
                 f'<input id="staging-pr" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" '
                 f'aria-controls="staging-prs" autocomplete="off" spellcheck="false" placeholder="Type a PR number or a word from its title"{title}>'
                 f'<button type="button" id="staging-chev" class="sb-chev" tabindex="-1" aria-label="Show every pull request">{CHEVRON}</button>'
                 '</span><div id="staging-prs" class="sb-pop" hidden><span class="sb-head"></span>'
                 '<div class="sb-list" role="listbox" aria-label="Pull requests"></div></div></span>')
    if pr:
        n, commits = pr["number"], pr["commits"]
        shown = next((c for c in commits if c["sha"] == commit), None) if commit else None
        if shown:
            grey = "" if shown["app"] else " sb-grey"
            face = (f'<span class="sb-sha">{shown["sha"][:7]}</span>'
                    f'<span class="sb-msg">{html.escape(first_line(shown["message"]))}</span>')
            ctitle = f'{shown["sha"][:7]} · {first_line(shown["message"])}'
        else:   # Live: master's commit
            grey = ""
            face = (f'<span class="sb-sha">{live["sha"][:7]}</span><span class="sb-msg sb-keep">master</span>'
                    '<span class="sb-livepill">Live</span>')
            ctitle = f"Live: master · commit {live['sha'][:7]}, what mienergiapr.com shows right now"
        rows = []
        for i, c in enumerate(commits[:KEEP]):
            here = ' aria-current="true"' if shown and c["sha"] == shown["sha"] else ""
            extra = ('<span class="sb-pill sb-latest">Latest</span>' + sync_pill(pr)) if i == 0 else ""
            rows.append(f'<a class="sb-row{"" if c["app"] else " sb-grey"}" href="/pr-{n}/{c["sha"][:7]}/"{here}>'
                        f'<span class="sb-sha">{c["sha"][:7]}</span><span class="sb-msg">{html.escape(first_line(c["message"]))}</span>'
                        f'{extra}<span class="sb-when">{day(c["date"])}</span>'
                        f'<span class="sb-tick">{TICK if here else ""}</span></a>')
        count = min(len(commits), KEEP)
        head = f"Last {count} commit{'' if count == 1 else 's'} + live (master)"
        here = ' aria-current="true"' if on_live else ""
        live_row = (f'<span class="sb-sep" aria-hidden="true"></span><a class="sb-row" href="/pr-{n}/live/"{here} '
                    f'title="What mienergiapr.com shows right now"><span class="sb-sha">{live["sha"][:7]}</span>'
                    f'<span class="sb-msg">master <span class="sb-livepill">Live</span></span>'
                    f'<span class="sb-tick">{TICK if on_live else ""}</span></a>')
        # "PR" and "Commit" sit inside their boxes (#262): the label over the PR box's left padding, the word as the button's first text.
        parts.append('<span class="sb-commits"><span class="sb-cfield">'
                     f'<button type="button" id="staging-commit" class="{grey.strip()}" aria-haspopup="true" aria-expanded="false" '
                     f'aria-controls="staging-commits" title="{html.escape(ctitle)}">'
                     f'<span class="sb-word">Commit</span>{face}{CHEVRON}</button>'
                     f'<div id="staging-commits" class="sb-pop" hidden><span class="sb-head">{head}</span>{"".join(rows)}{live_row}'
                     '</div></span></span>')
        if pr["app"] or pr.get("tools"):   # Edits become a comment on the PR: greyed out on Live, none on a PR with no app text to change,
            # unless it changes the staging tools (#250): then Edit is what it changes, tried on the app it shows
            tip = "Edit panel isn’t available on Live" if on_live else "Open edit panel"
            off = " disabled" if on_live else ""
            parts.append(f'<button type="button" id="se-toggle" aria-pressed="false" aria-label="{tip}" data-tip="{tip}"{off}>'
                         f'{PANEL_ICON}<span class="se-tlabel">Open edit panel</span></button>')
        if shown and not shown["app"]:
            parts.append(note(pr, shown, live))
    parts.append(SCRIPT)
    if pr and commit and (pr["app"] or pr.get("tools")):
        parts.append("<script>\n" + EDIT_JS + "</script>")
    parts.append("</div>")
    return "\n".join(parts)


def add_bar(path, tag_fix, bar_html):
    """Writes the <html> tag change and the bar right after <body> into the copy at path."""
    with open(path, encoding="utf-8") as f:
        page = f.read()
    m = re.search(r"<html\b[^>]*>", page)
    if not m:
        sys.exit(f"{path}: no <html> tag")
    page = page[: m.start()] + tag_fix(m.group(0)) + page[m.end():]
    page, n = re.subn(r"(<body\b[^>]*>)", lambda b: b.group(1) + "\n" + bar_html, page, count=1)
    if n != 1:
        sys.exit(f"{path}: no <body> tag")
    with open(path, "w", encoding="utf-8") as f:
        f.write(page)


def check_sha(sha, what):
    if not re.fullmatch(r"[0-9a-f]{40}", sha or ""):
        sys.exit(f"{what}: not a commit hash: {sha!r}")


# A copy whose app code is older than the commit in its label (#187, #225) gets this just before js/init.js (#259), so it
# still reads "Staging · PR #N · abc1234". Code that has appLabel() but no commit ("Preview · PR #N", from before #187) gets
# appLabel() replaced, which also covers Settings → About. Code from before the PR label (#121) writes "EnergíaPR vX.Y.Z"
# straight into the footer, so the footer's first part is set again every time the app redraws it, and shows it in Settings
# → About through its 'set.about.version' string, which is set to the label in both languages.
OLD_LABEL_JS = """<script>/* Staging only (#259): this commit's app is older than the commit in its label. */
(function () {
  var root = document.documentElement;
  var label = 'Staging \\u00b7 PR #' + root.getAttribute('data-pr') + ' \\u00b7 ' + (root.getAttribute('data-commit') || '').slice(0, 7);
  if (typeof appLabel === 'function') { appLabel = function () { return label; }; return; }
  if (typeof I18N === 'object' && I18N && typeof I18N.add === 'function') {
    I18N.add({ en: { 'set.about.version': label }, es: { 'set.about.version': label } });
  }
  var footer = document.getElementById('footer');
  if (!footer) return;
  function fix() { var s = footer.firstElementChild; if (s && s.textContent !== label) s.textContent = label; }
  new MutationObserver(fix).observe(footer, { childList: true, subtree: true, characterData: true });
  fix();
})();
</script>
"""


def old_label(dest):
    """Whether a copy's app code is older than the commit in its label: its js/core.js never reads data-commit (#187)."""
    with open(os.path.join(dest, "js", "core.js"), encoding="utf-8") as f:
        return "data-commit" not in f.read()


def add_old_label(path):
    """Puts OLD_LABEL_JS right before js/init.js (the app's boot), or before </body> in a copy that has no such tag."""
    with open(path, encoding="utf-8") as f:
        page = f.read()
    page, n = re.subn(r'(<script\b[^>]*\bsrc="js/init\.js")', lambda m: OLD_LABEL_JS + m.group(1), page, count=1)
    if n != 1:
        page, n = re.subn(r"(</body>)", lambda m: OLD_LABEL_JS + m.group(1), page, count=1)
    if n != 1:
        sys.exit(f"{path}: no js/init.js and no </body> to put the label fix before")
    with open(path, "w", encoding="utf-8") as f:
        f.write(page)


# The app's Content Security Policy (#280) runs no inline script, so a copy whose index.html has one gets the hash of each
# inline script it now holds (the bar, the Edit panel, the old-label fix) added to its script-src, and the staging tools run
# there as they do without a policy. A copy from before the policy has no such tag and is left as it is.
CSP_META = re.compile(r'(<meta\s+http-equiv="Content-Security-Policy"\s+content=")([^"]*)(")', re.I)
INLINE_SCRIPT = re.compile(r"<script\b([^>]*)>(.*?)</script>", re.S | re.I)


def runs_as_script(attrs):
    """Whether a <script> with these attributes is code the browser runs (not JSON data, not a src= file)."""
    if re.search(r"\bsrc\s*=", attrs, re.I):
        return False
    m = re.search(r"""\btype\s*=\s*["']?([^"'\s>]+)""", attrs, re.I)
    return m is None or m.group(1).lower() in ("text/javascript", "application/javascript", "module")


def allow_inline_scripts(path):
    """Adds the sha256 of every inline script in the copy at path to its policy's script-src, if it has a policy."""
    with open(path, encoding="utf-8") as f:
        page = f.read()
    m = CSP_META.search(page)
    if not m:
        return
    hashes = []
    for s in INLINE_SCRIPT.finditer(page):
        if runs_as_script(s.group(1)):
            digest = base64.b64encode(hashlib.sha256(s.group(2).encode("utf-8")).digest()).decode("ascii")
            if f"'sha256-{digest}'" not in hashes:
                hashes.append(f"'sha256-{digest}'")
    if not hashes:
        return
    policy, n = re.subn(r"(\bscript-src\b[^;]*)", lambda d: d.group(1).rstrip() + " " + " ".join(hashes), m.group(2), count=1)
    if n != 1:
        sys.exit(f"{path}: its Content Security Policy has no script-src")
    page = page[: m.start()] + m.group(1) + policy + m.group(3) + page[m.end():]
    with open(path, "w", encoding="utf-8") as f:
        f.write(page)


def finish_copy(site, builds, live_dir, pr, commit, prs, live):
    """One commit's copy: its own build, or the build of the app it shares (Live when the PR changes no app files)."""
    sha = commit["sha"]
    check_sha(sha, f"pr-{pr['number']}")
    if commit["app"]:
        src = os.path.join(builds, sha[:7])
    elif commit.get("same"):
        check_sha(commit["same"], f"pr-{pr['number']} {sha[:7]} same")
        src = os.path.join(builds, commit["same"][:7])
    else:
        src = live_dir
    if not os.path.isfile(os.path.join(src, "index.html")):
        sys.exit(f"pr-{pr['number']} {sha[:7]}: no build at {src}")
    dest = f"{site}/pr-{pr['number']}/{sha[:7]}"
    shutil.copytree(src, dest)

    def tag_fix(tag):
        tag = re.sub(r'\s*\bdata-live="[^"]*"', "", tag)
        if re.search(r'\bdata-pr="\d+"', tag) is None:   # a commit from before the PR number was set, or master's copy
            tag = re.sub(r'\s*\bdata-pr="[^"]*"', "", tag).replace("<html", f'<html data-pr="{pr["number"]}"', 1)
        return tag.replace("<html", f'<html data-commit="{sha}"', 1)
    add_bar(f"{dest}/index.html", tag_fix, bar(prs, pr, sha, live))
    if old_label(dest):
        add_old_label(f"{dest}/index.html")
    allow_inline_scripts(f"{dest}/index.html")


def finish_live(site, pr, live_dir, live, prs):
    """A pull request's Live: a copy of master in SITE/pr-<N>/live/, marked as Live for the footer, with no PR number."""
    dest = f"{site}/pr-{pr['number']}/live"
    shutil.copytree(live_dir, dest)

    def tag_fix(tag):
        tag = re.sub(r'\s*\bdata-pr="[^"]*"', "", tag)
        return tag.replace("<html", f'<html data-commit="{live["sha"]}" data-live="true"', 1)
    add_bar(f"{dest}/index.html", tag_fix, bar(prs, pr, None, live))
    allow_inline_scripts(f"{dest}/index.html")


# The site's own pages (start page, redirects) use master's icon files, copied to the site root by copy_icons (#232).
ICON_LINKS = """<link rel="icon" href="/icons/icon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">"""


def copy_icons(site, live_dir):
    """Master's favicon.ico and icons/ to the site root; False when master has none (before #227), so no page links them."""
    have = os.path.isfile(os.path.join(live_dir, "favicon.ico")) and os.path.isdir(os.path.join(live_dir, "icons"))
    if have:
        shutil.copy2(os.path.join(live_dir, "favicon.ico"), site)
        shutil.copytree(os.path.join(live_dir, "icons"), os.path.join(site, "icons"), dirs_exist_ok=True)
    return have


def redirect_page(target, title, icons=False):
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow">
<title>{html.escape(title)}</title>
{ICON_LINKS if icons else ""}
<script>location.replace('{target}' + location.hash);</script>
<meta http-equiv="refresh" content="0; url={target}">
</head><body><p><a href="{target}">{html.escape(title)}</a></p></body></html>
"""


def start_page(prs, live, icons=False):
    cards = []
    for p in prs:
        # #272: the number opens the pull request on GitHub, the title opens it here (the whole card is the title's link);
        # then the first paragraph of its Summary and the issues it closes, when it has them.
        n = p["number"]
        url = p.get("url") or f"https://github.com/{REPO}/pull/{n}"
        summary = (p.get("summary") or "").strip()
        closes = [int(i) for i in p.get("closes") or []]
        extra = f'\n<p class="summary">{html.escape(summary)}</p>' if summary else ""
        if closes:
            links = " ".join(f'<a href="https://github.com/{REPO}/issues/{i}" target="_blank" rel="noopener">#{i}</a>' for i in closes)
            extra += f'\n<p class="closes">Closes: {links}</p>'
        cards.append(f"""<article class="card{'' if p['app'] else ' grey'}"{'' if p['app'] else ' title="No app change in this PR: it shows the app as Live has it"'}>
<span class="top"><a class="num" href="{html.escape(url)}" target="_blank" rel="noopener" title="Open #{n} on GitHub" aria-label="#{n} on GitHub (opens a new tab)">#{n}</a>{pill(p)}<span class="when" data-when="{html.escape(p["updated"])}"></span></span>
<a class="title" href="/pr-{n}/">{html.escape(p["title"])}</a>{extra}
</article>""")
    body = ('<div class="cards">\n' + "\n".join(cards) + "\n</div>") if prs else '<p class="muted">No pull request is open right now.</p>'
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>EnergíaPR · Staging</title>
{ICON_LINKS if icons else ""}
<style>
body{{margin:0;background:#F7F9FA;color:#13202D;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}}
main{{max-width:960px;margin:0 auto;padding:56px 20px 40px;display:flex;flex-direction:column;align-items:center;gap:24px;text-align:center}}
h1{{margin:0;font-size:28px}}
.muted{{margin:0;color:#4A5866}}
.cards{{width:100%;display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:14px;text-align:left}}
.card{{position:relative;display:flex;flex-direction:column;gap:8px;padding:18px 20px;background:#FFFFFF;border:1px solid #D6DEE5;
  border-radius:12px;color:#13202D}}
.card.grey,.card.grey .title{{color:#6B7A88}}
.card:hover,.card:focus-within{{border-color:#1F5C9E}}
.top{{display:flex;align-items:center;gap:8px;font-size:13px;color:#4A5866}}
.num{{position:relative;z-index:1;font-family:ui-monospace,monospace;font-size:14px;color:#1F5C9E;text-underline-offset:2px}}
.sb-pill{{font-size:12px;font-weight:600;border-radius:999px;padding:0 8px;border:1px solid;white-space:nowrap}}
.sb-ready{{color:#1E6B3F;background:#EEF8F1;border-color:#6DB58A}}
.sb-draft{{color:#173F66;background:#E7F0F9;border-color:#7FA6D1}}
.when{{margin-left:auto}}
.title{{font-size:17px;font-weight:700;line-height:1.3;color:#13202D;text-decoration:none}}
.title::after{{content:"";position:absolute;inset:0;border-radius:12px}}
.title:focus-visible{{outline:none}}
.card:has(.title:focus-visible){{outline:3px solid #8DB8E8;outline-offset:2px}}
.num:focus-visible,.closes a:focus-visible{{outline:3px solid #8DB8E8;outline-offset:2px;border-radius:3px}}
.summary{{margin:0;font-size:14px;line-height:1.45;color:#4A5866;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}}
.closes{{margin:0;font-size:13px;color:#4A5866}}
.closes a{{position:relative;z-index:1;color:#1F5C9E;text-underline-offset:2px}}
</style>
</head>
<body>
{bar(prs, live=live)}
<main>
<div>
<h1>Choose a pull request to test</h1>
<p class="muted">Type its number or a word from its title in the bar above, or pick one below. Its last 5 commits, and what’s live now, are in the bar.</p>
</div>
{body}
<p class="muted" style="font-size:13px">Saved data carries over between pull requests.</p>
</main>
<script>
document.querySelectorAll('[data-when]').forEach(function (el) {{
  var d = new Date(el.getAttribute('data-when'));
  if (!isNaN(d)) el.textContent = 'Updated ' + d.toLocaleString(undefined, {{ month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }});
}});
</script>
</body>
</html>
"""


def main():
    ap = argparse.ArgumentParser(description="Finishes the staging site (#183, #225).")
    ap.add_argument("site")
    ap.add_argument("--builds", required=True, help="one folder of app files per commit that changes the app, named by its 7-character commit")
    ap.add_argument("--live", required=True, help="master's app files (tools/collect_app_files.sh), copied as each pull request's Live")
    ap.add_argument("--live-sha", required=True, help="master's commit, 40 characters")
    ap.add_argument("--live-message", default="", help="master's commit message")
    args = ap.parse_args()
    site = args.site.rstrip("/")
    if not os.path.isfile(os.path.join(args.live, "index.html")):
        sys.exit(f"--live {args.live}: no index.html")
    check_sha(args.live_sha, "--live-sha")
    live = {"sha": args.live_sha, "message": args.live_message}
    prs = [p for p in json.load(sys.stdin) if p.get("commits")]
    for p in prs:
        p["commits"] = p["commits"][:KEEP]
        p.setdefault("app", any(c["app"] for c in p["commits"]))
    prs.sort(key=lambda p: p["number"])
    os.makedirs(site, exist_ok=True)
    icons = copy_icons(site, args.live)
    for pr in prs:
        for c in pr["commits"]:
            finish_copy(site, args.builds, args.live, pr, c, prs, live)
        finish_live(site, pr, args.live, live, prs)
        to = landing(pr)["sha"][:7]
        with open(f"{site}/pr-{pr['number']}/index.html", "w", encoding="utf-8") as f:
            f.write(redirect_page(f"/pr-{pr['number']}/{to}/", f"PR #{pr['number']}", icons))
    with open(f"{site}/index.html", "w", encoding="utf-8") as f:
        f.write(start_page(prs, live, icons))
    print(f"{site}: " + (", ".join(f"#{p['number']} ({len(p['commits'])} commits{'' if p['app'] else ', no app change'})" for p in prs)
                         or "no pull requests") + f"; Live at {live['sha'][:7]}")


if __name__ == "__main__":
    main()
