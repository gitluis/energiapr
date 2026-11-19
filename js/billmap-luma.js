/* EnergíaPR — billmap-luma.js
 * The field map behind the Bill Preview page (DESIGN.md §5.5): every field printed on a LUMA bill, what the app
 * does with it, and where it sits on the four pages. The page draws its marks from this list, so the list is the
 * single place to change when intake changes; tools/check_fingerprint.js fails when it disagrees with
 * Fingerprint's whitelists (ACCOUNT_KEEP, METER_KEEP, TOP_DROP, SOURCE_DROP).
 *
 * status  saved  kept on this device, as printed
 *         code   read once and turned into a one-way code; the printed value is discarded
 *         never  never read
 *         skip   not read (not needed, or not readable from the text yet)
 *
 * keeps / drops name model paths (DESIGN.md §4): 'account.cycle', 'meter.number', 'charges' (a whole branch).
 * The numbers people see (1–16) are each field's position in this list.
 *
 * The example bill is a copy of the synthetic sample samples/bills/2026-10.json, kept here so the page also works
 * from file://, where fetch is blocked; the check fails if the two drift apart. The account number and salt are
 * invented; the codes are what js/fingerprint.js gives for them (also checked).
 */
'use strict';

const BillMap = {
  profile: 'luma',
  pages: 4,
  fields: [
    { id: 'name', status: 'never', pages: [1], drops: ['customer', 'customerName', 'name'] },
    { id: 'address', status: 'never', pages: [1, 3, 4], drops: ['address', 'serviceAddress', 'mailingAddress'] },
    { id: 'account', status: 'code', pages: [1], keyed: 'account.number' },
    { id: 'period', status: 'saved', pages: [1], keeps: ['period.start', 'period.end', 'period.issued', 'period.due', 'account.cycle'] },
    { id: 'comparison', status: 'saved', pages: [1], keeps: ['comparison'] },
    { id: 'averages', status: 'skip', pages: [1] },
    { id: 'explainer', status: 'skip', pages: [2] },
    { id: 'balance', status: 'saved', pages: [1, 2, 3, 4], keeps: ['balance'] },
    { id: 'pie', status: 'skip', pages: [3] },
    { id: 'tariff', status: 'saved', pages: [3], keeps: ['account.tariff', 'account.tariffLabel'] },
    { id: 'meterNumber', status: 'never', pages: [3], drops: ['meter.number'] },
    { id: 'reading', status: 'saved', pages: [1, 3], keeps: ['meter.prev', 'meter.curr', 'meter.constant', 'meter.readingType', 'meter.marker', 'kwh', 'period.days'] },
    { id: 'charges', status: 'saved', pages: [3], keeps: ['charges'] },
    { id: 'history', status: 'saved', pages: [4], keeps: ['history13'] },
    { id: 'fileName', status: 'never', pages: [], drops: ['source.file'] },
    { id: 'codes', status: 'code', pages: [] }
  ],

  /** 1-based number shown to people, by field id. */
  number(id) { return BillMap.fields.findIndex(f => f.id === id) + 1; },
  field(id) { return BillMap.fields.find(f => f.id === id) || null; },
  byNumber(n) { return BillMap.fields[n - 1] || null; },
  /** Fields with a mark on a page, in number order. */
  onPage(page) { return BillMap.fields.filter(f => f.pages.indexOf(page) >= 0); },
  /** { saved, code, never, skip } counts for one page. */
  counts(page) {
    const c = { saved: 0, code: 0, never: 0, skip: 0 };
    BillMap.onPage(page).forEach(f => { c[f.status]++; });
    return c;
  },

  /* ---- Example: invented account number and salt, the sample bill, and the codes the app makes from them ---- */
  example: {
    sample: '2026-10',
    account: '1234567890',
    salt: '3f9a1c0b7e5d4a2b8c6e0f1a2b3c4d5e',
    codes: {
      account: '24e9944ef2ecf3a66503b8011220a8c21fca2dd0f2305c648a02757f3cc15029',
      bill: 'e6d59a1c9f48e4615563d10124229a91897562dc03934b73ecf261a9f93c8633',
      content: '14da90130b015ad2c1c242dd3db442a255c54a5987523748fee05a36a96d38ce'
    },
    // The 13-month history (page 4) and the "same month last year" bar come from the sample's printed history.
    bill: {
      id: 'bill_2026-09-13',
      source: { parsedAt: '2026-11-02T00:00:00Z', parserVersion: 'sample-1.3', billFormat: 'F2' },
      account: { tariff: 'GRS', tariffLabel: 'Servicio Residencial General', cycle: '09' },
      period: { start: '2026-09-13', end: '2026-10-11', days: 29, issued: '2026-10-11', due: '2026-11-13' },
      meter: { prev: 7238, curr: 7416, constant: 10, readingType: 'actual' },
      kwh: 1780,
      charges: {
        customer: { amount: 8.0 },
        consumption: { kwh: 425, rate: 0.08648, amount: 36.75 },
        consumptionAdd: { kwh: 1355, rate: 0.08648, amount: 117.18 },
        serviceSubtotal: 161.93,
        clauses: [
          { code: 'FCA', label: 'Cláusula FCA-Ajuste Cargo de Combustible', kwh: 1780, rate: 0.1101, amount: 195.98 },
          { code: 'PPCA', label: 'Cláusula PPCA-Ajuste por Compra de Energía', kwh: 1780, rate: 0.0523, amount: 93.09 },
          { code: 'CILTA', label: 'Cláusula CILTA-CELI (Municipios)', kwh: 1780, rate: 0.007386, amount: 13.15 },
          { code: 'SUBA_HH', label: 'Cláusula SUBA-Subsidios HH', kwh: 1780, rate: 0.014338, amount: 25.52 },
          { code: 'SUBA_NHH', label: 'Cláusula SUBA-Subsidios NHH', kwh: 1780, rate: 0.000865, amount: 1.54 },
          { code: 'EE', label: 'Cláusula EE-Cargo Eficiencia Energética', kwh: 1780, rate: 0.000853, amount: 1.52 }
        ],
        clausesSubtotal: 330.8,
        current: 492.73
      },
      adjustments: [],
      balance: { previous: 314.38, payments: -314.38, adjustments: 0.0, total: 492.73, deposit: 150.0 },
      comparison: {
        prevMonth: { kwh: 1150, rate: 0.2734, readingType: 'estimated' },
        sameMonthLastYear: { kwh: 1410, rate: 0.2691, readingType: 'actual' }
      },
      history13: [
        { ym: '2025-10', kwh: 1410, type: 'actual', costPerKwh: 0.2691 },
        { ym: '2025-11', kwh: 1310, type: 'actual', costPerKwh: 0.2691 },
        { ym: '2025-12', kwh: 1310, type: 'actual', costPerKwh: 0.2691 },
        { ym: '2026-01', kwh: 1170, type: 'adjusted', costPerKwh: 0.2626 },
        { ym: '2026-02', kwh: 1180, type: 'actual', costPerKwh: 0.2626 },
        { ym: '2026-03', kwh: 960, type: 'actual', costPerKwh: 0.2629 },
        { ym: '2026-04', kwh: 1290, type: 'actual', costPerKwh: 0.2708 },
        { ym: '2026-05', kwh: 1310, type: 'actual', costPerKwh: 0.2708 },
        { ym: '2026-06', kwh: 1570, type: 'actual', costPerKwh: 0.2706 },
        { ym: '2026-07', kwh: 1630, type: 'actual', costPerKwh: 0.2713 },
        { ym: '2026-08', kwh: 1370, type: 'actual', costPerKwh: 0.2723 },
        { ym: '2026-09', kwh: 1150, type: 'estimated', costPerKwh: 0.2734 },
        { ym: '2026-10', kwh: 1780, type: 'actual', costPerKwh: 0.2768 }
      ],
      warnings: []
    },
    // Days printed on the comparison bars: the sample bills those months came from.
    comparisonDays: { prevMonth: 33, sameMonthLastYear: 29 }
  }
};

if (typeof module !== 'undefined') module.exports = BillMap;
