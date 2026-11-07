#!/usr/bin/env node
/* Checks js/fingerprint.js: the SHA-256 against Node's crypto, account keys, what intake drops,
 * and how duplicates, changed bills and second accounts are told apart.
 * Every account number, name and address here is invented. Run: node tools/check_fingerprint.js
 * Node only (no npm packages). Exit code 1 on any failure.
 */
'use strict';
const path = require('path');
const fs = require('fs');
const nodeCrypto = require('crypto');
const root = path.join(__dirname, '..');
const F = require(path.join(root, 'js', 'fingerprint.js'));
const samples = JSON.parse(fs.readFileSync(path.join(root, 'samples', 'bills.json'), 'utf8'));

let fails = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? '  — ' + detail : ''));
  if (!ok) fails++;
}
const clone = o => JSON.parse(JSON.stringify(o));
const ACCOUNT = '1234567890', OTHER = '5550001111', SALT = 'a1'.repeat(16);

(async () => {
  /* ---------- SHA-256 ---------- */
  const ref = s => nodeCrypto.createHash('sha256').update(s, 'utf8').digest('hex');
  const inputs = ['', 'abc', 'Energía ñ €', '🙂'.repeat(40)];
  for (let n = 0; n <= 300; n++) inputs.push('x'.repeat(n));
  const wrong = inputs.filter(s => F.sha256(s) !== ref(s));
  check('SHA-256 matches Node crypto on ' + inputs.length + ' inputs (every length 0–300, non-ASCII)', wrong.length === 0, wrong.length + ' differ');

  /* ---------- Account key ---------- */
  const k1 = await F.accountKey(ACCOUNT, SALT);
  const want = nodeCrypto.pbkdf2Sync(ACCOUNT, 'utility-bills|account|v1|' + SALT, F.KDF_ITERATIONS, 32, 'sha256').toString('hex');
  check('account key is PBKDF2-SHA-256 with ' + F.KDF_ITERATIONS + ' iterations', k1 === want);
  check('same number and salt → same key', k1 === await F.accountKey(ACCOUNT, SALT));
  check('spaces and dashes in the number do not matter', k1 === await F.accountKey('1234-567 890', SALT));
  check('another salt → another key', k1 !== await F.accountKey(ACCOUNT, 'b2'.repeat(16)));
  check('another account → another key', k1 !== await F.accountKey(OTHER, SALT));
  check('a last-4 is never keyed', (await F.accountKey('7890', SALT)) === null);
  check('no salt → no key', (await F.accountKey(ACCOUNT, null)) === null);
  check('key does not contain the number', k1.indexOf(ACCOUNT) < 0 && /^[0-9a-f]{64}$/.test(k1));

  /* ---------- Intake drops identifying fields ---------- */
  const raw = clone(samples[5]);
  raw.customerName = 'Persona Inventada';
  raw.serviceAddress = '1 Calle Inventada';
  raw.account = Object.assign({}, raw.account, { number: ACCOUNT, numberLast4: '7890', serviceAddressHash: 'feedfacefeedface', holder: 'Persona Inventada', key: 'from-another-browser' });
  raw.meter = Object.assign({}, raw.meter, { number: '000111222', serial: 'ZX-1' });
  raw.source = Object.assign({}, raw.source, { file: 'bill-' + ACCOUNT + '.pdf' });
  raw.fingerprint = { v: 1, id: 'forged', content: 'forged' };
  const taken = await F.intake(raw, { salt: SALT });
  const text = JSON.stringify(taken);
  const leaks = [ACCOUNT, '7890', 'feedface', 'Inventada', '000111222', 'ZX-1', '.pdf', 'forged', 'from-another-browser'].filter(x => text.indexOf(x) >= 0);
  check('intake keeps no name, address, account number, last-4, meter number or file name', leaks.length === 0, leaks.join(', '));
  check('intake works out the account key', taken.account.key === k1);
  check('intake keeps tariff, cycle and the readings', taken.account.tariff === 'GRS' && taken.account.cycle === '09' &&
    taken.meter.prev === samples[5].meter.prev && taken.meter.curr === samples[5].meter.curr && taken.meter.readingType === samples[5].meter.readingType);
  check('intake leaves the charges untouched', JSON.stringify(taken.charges) === JSON.stringify(samples[5].charges) && taken.kwh === samples[5].kwh);
  check('intake does not change the record it was given', raw.account.number === ACCOUNT && raw.meter.number === '000111222');
  const kept = await F.intake({ ...clone(samples[5]), account: { tariff: 'GRS', key: k1 } }, { salt: SALT, keepKey: true });
  check('a bill already stored here keeps its account key', kept.account.key === k1);
  const cache = new Map();
  await Promise.all([F.intake(raw, { salt: SALT, cache }), F.intake(raw, { salt: SALT, cache })]);
  check('one import derives each account number once', cache.size === 1);

  /* ---------- Fingerprints ---------- */
  const stampAll = (bills, key) => bills.map(b => F.stamp(b, 'luma', key));
  const stored = stampAll(await Promise.all(samples.map(b => F.intake(b, { salt: SALT }))), null);
  check('the samples carry no identifying field', samples.every(b => !F.needsIntake(F.stamp(b, 'luma', null))));
  check('24 samples → 24 different bill fingerprints', new Set(stored.map(b => b.fingerprint.id)).size === 24);
  check('fingerprints are 64 hex characters', stored.every(b => /^[0-9a-f]{64}$/.test(b.fingerprint.id) && /^[0-9a-f]{64}$/.test(b.fingerprint.content)));
  const b0 = stored[3];
  check('bill fingerprint changes with the utility profile', F.stamp(b0, 'other-utility', null).fingerprint.id !== b0.fingerprint.id);
  check('bill fingerprint changes with the account', F.stamp(b0, 'luma', k1).fingerprint.id !== b0.fingerprint.id);
  check('bill fingerprint ignores the amounts', F.stamp({ ...b0, kwh: b0.kwh + 10 }, 'luma', null).fingerprint.id === b0.fingerprint.id);
  check('content fingerprint changes with kWh', F.stamp({ ...b0, kwh: b0.kwh + 10 }, 'luma', null).fingerprint.content !== b0.fingerprint.content);
  check('content fingerprint changes with one cent', F.stamp({ ...b0, charges: { ...b0.charges, current: b0.charges.current + 0.01 } }, 'luma', null).fingerprint.content !== b0.fingerprint.content);
  check('content fingerprint changes with the reading type', F.stamp({ ...b0, meter: { ...b0.meter, readingType: 'estimated' === b0.meter.readingType ? 'actual' : 'estimated' } }, 'luma', null).fingerprint.content !== b0.fingerprint.content);
  const moved = clone(b0); moved.charges.clauses[0].amount += 0.5; moved.charges.clauses[1].amount -= 0.5;
  check('content fingerprint changes when money moves between lines (same kWh, same total)', F.stamp(moved, 'luma', null).fingerprint.content !== b0.fingerprint.content);
  const rerated = clone(b0); rerated.charges.clauses[0].rate += 0.0001;
  check('content fingerprint changes with a clause rate', F.stamp(rerated, 'luma', null).fingerprint.content !== b0.fingerprint.content);
  check('content fingerprint changes with the days', F.stamp({ ...b0, period: { ...b0.period, days: b0.period.days + 1 } }, 'luma', null).fingerprint.content !== b0.fingerprint.content);
  check('content fingerprint changes with the meter readings (same kWh)', F.stamp({ ...b0, meter: { ...b0.meter, prev: b0.meter.prev + 1, curr: b0.meter.curr + 1 } }, 'luma', null).fingerprint.content !== b0.fingerprint.content);
  const relabelled = clone(b0); relabelled.charges.clauses[0].label += ' (reimpresa)';
  check('content fingerprint ignores a reprinted label', F.stamp(relabelled, 'luma', null).fingerprint.content === b0.fingerprint.content);
  const extra = clone(b0); extra.charges.clauses.push({ code: 'OTHER', label: 'Cláusula nueva', kwh: b0.kwh, rate: 0, amount: 0 });
  check('content fingerprint changes with a new line, even at $0', F.stamp(extra, 'luma', null).fingerprint.content !== b0.fingerprint.content);
  check('content fingerprint ignores binary rounding noise', F.stamp({ ...b0, charges: { ...b0.charges, current: b0.charges.current + 1e-9 } }, 'luma', null).fingerprint.content === b0.fingerprint.content);

  /* ---------- Classify ---------- */
  const again = stampAll([clone(samples[3]), clone(samples[4])], null);
  let c = F.classify(stored, again);
  check('the same bills again → duplicates, nothing added', c.duplicates.length === 2 && !c.added.length && !c.updated.length);
  const revised = stampAll([{ ...clone(samples[3]), kwh: samples[3].kwh + 50 }], null);
  c = F.classify(stored, revised);
  check('same bill, different kWh → updated, not added', c.updated.length === 1 && !c.added.length && c.updated[0].old === stored[3]);
  const reissued = clone(samples[3]); reissued.period.end = '2099-01-01';
  c = F.classify(stored, stampAll([reissued], null));
  check('same start, different end → updated, not a second bill for the month', c.updated.length === 1 && !c.added.length);
  const moved2 = clone(samples[3]); moved2.period.start = samples[3].period.start.replace(/\d\d$/, d => String(+d + 1).padStart(2, '0')); moved2.id = 'bill_' + moved2.period.start;
  c = F.classify(stored, stampAll([moved2], null));
  check('different start, same end → updated, not a second bill for the month', c.updated.length === 1 && !c.added.length && c.updated[0].old === stored[3]);
  const linesOnly = clone(samples[3]); linesOnly.charges.clauses[0].amount += 0.5; linesOnly.charges.clauses[1].amount -= 0.5;
  c = F.classify(stored, stampAll([linesOnly], null));
  check('same bill with money moved between lines → updated, not a duplicate', c.updated.length === 1 && !c.duplicates.length);
  c = F.classify(stored.slice(0, 10), stampAll(samples.slice(8, 14).map(clone), null));
  check('a mixed file → 4 added, 2 duplicates', c.added.length === 4 && c.duplicates.length === 2 && !c.updated.length);
  c = F.classify([], stampAll([clone(samples[3]), { ...clone(samples[3]), kwh: 1 }], null));
  check('a bill twice in one file counts once, last copy wins', c.added.length === 1 && c.added[0].kwh === 1);

  /* ---------- Accounts ---------- */
  const mine = stampAll(await Promise.all(samples.slice(0, 3).map(b => F.intake({ ...clone(b), account: { ...b.account, number: ACCOUNT } }, { salt: SALT }))), null);
  const theirs = await Promise.all(samples.slice(0, 3).map(b => F.intake({ ...clone(b), account: { ...b.account, number: OTHER } }, { salt: SALT })));
  check('two accounts → two keys', F.keys(mine.concat(theirs)).length === 2);
  const keyless = stampAll(samples.slice(0, 3).map(clone), F.keys(mine)[0]);
  check('a bill with no account number takes the workspace account', keyless.every((b, i) => b.fingerprint.id === mine[i].fingerprint.id && b.account.key === k1));
  c = F.classify(mine, keyless);
  check('…and is then recognised as a duplicate', c.duplicates.length === 3);

  /* ---------- Export ---------- */
  const out = JSON.stringify(mine.map(F.forExport));
  check('an export carries no account key or fingerprint', out.indexOf(k1) < 0 && out.indexOf('fingerprint') < 0 && out.indexOf('"key"') < 0);
  check('needsIntake spots a bill stamped with an earlier fingerprint version', F.needsIntake({ ...mine[0], fingerprint: { ...mine[0].fingerprint, v: F.V - 1 } }));
  check('the account key keeps its own version (stored keys still match new imports)', F.KEY_V === 1 && k1 === want);
  check('needsIntake spots a bill from an earlier version', F.needsIntake({ ...mine[0], account: { numberLast4: '0000' } }) && F.needsIntake({ ...mine[0], fingerprint: undefined }) && !F.needsIntake(mine[0]));

  console.log(fails ? '\n' + fails + ' check(s) failed' : '\nAll fingerprint checks passed');
  process.exit(fails ? 1 : 0);
})();
