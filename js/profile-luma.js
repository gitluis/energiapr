/* EnergíaPR — profile-luma.js
 * Display facts from the LUMA profile in docs/BILL-FORMATS.md: reading markers, who regulates,
 * where to complain. No rates here: rates are always read from the bills (CLAUDE.md §4).
 */
'use strict';

const Profile = {
  id: 'luma',
  utility: 'LUMA Energy',
  markers: { actual: 'L', estimated: 'E' },
  readingChannels: { app: 'Mi LUMA', phone: '1-844-888-5862' },
  // Island-wide generation by fuel, fiscal year 2022 (Jul 2021 – Jun 2022), the newest official shares found:
  // EIA Puerto Rico Territory Profile and Energy Estimates, page last updated Jan 19 2023. Fuel Check, Detailed.
  generationMix: {
    fiscalYear: 2022, shares: { gas: 43, oil: 37, coal: 17, renewables: 3 },
    source: 'U.S. EIA, Puerto Rico Territory Profile and Energy Estimates', url: 'https://www.eia.gov/state/analysis.php?sid=RQ'
  },
  objectionLaw: 'Ley 57-2014',
  regulator: { short: 'NEPR', name: 'Negociado de Energía de Puerto Rico', url: 'https://energia.pr.gov' },
  advocate: { short: 'OIPC', name: 'Oficina Independiente de Protección al Consumidor', url: 'https://oipc.pr.gov' },
  // Who runs the public power plants and who owns the assets (docs/BILL-FORMATS.md, LUMA profile).
  generator: 'Genera PR',
  owner: 'PREPA (AEE)',
  // Rate changes and the date bills started using them. Format follows the issue date: bills issued from
  // Jul 1 2026 use F2 for the whole period (BILL-FORMATS.md F2, Q15). Used for the Costs switchover note.
  rateChanges: [{ effective: '2026-07-01', format: 'F2' }],

  /* ---- Facts the PDF parser needs (docs/BILL-FORMATS.md, LUMA profile). Labels, never rates. ---- */
  tariffs: [{ code: 'GRS', label: 'Servicio Residencial General' }],
  /** Rate periods by issue date (the bill's format follows its issue date, Q15). */
  formats: [{ id: 'F1', until: '2026-06-30' }, { id: 'F2', from: '2026-07-01' }],
  formatFor(isoIssued) {
    if (!isoIssued) return null;
    const f = Profile.formats.find(x => (!x.from || isoIssued >= x.from) && (!x.until || isoIssued <= x.until));
    return f ? f.id : null;
  },
  /** Printed clause labels → codes (CLAUDE.md §6). Tested in order on the accent-stripped label; no match → OTHER. */
  clauseCodes: [
    { code: 'FCA', re: /\bfca\b/ },
    { code: 'PPCA', re: /\bppca\b/ },
    { code: 'CILTA', re: /\bcilta\b|\bceli\b/ },
    { code: 'SUBA_NHH', re: /\bnhh\b/ },
    { code: 'SUBA_HH', re: /\bsuba\b.*\bhh\b|\bhh\b/ },
    { code: 'EE', re: /\bee\b|eficiencia/ },
    { code: 'PENSIONES', re: /pension/ },
    { code: 'PROVISIONAL', re: /provisional/ }
  ],
  /** Line labels the parser anchors on (accent-stripped, lowercase). */
  labels: {
    customer: /cargo por cliente/,
    tier1: /cargo por consumo(?! adicional)/,
    tier2: /cargo por consumo adicional/,
    clause: /^clausula/,
    currentDetail: /detalle de (los )?cargos corrientes/,
    current: /cargos corrientes/,
    cancelledDetail: /detalle de (los )?cargos cancelados/,
    rebilledDetail: /detalle de (los )?cargos refacturados/,
    cancelledLine: /cargos cancelados/,
    rebilledLine: /cargos refacturados/,
    adjustment: /ajuste de factura|correccion de factura/,
    reason: /razon de cancelacion/,
    previousOwed: /cantidad adeudada del periodo anterior/,   // read first: "Balance" is already net of payments
    previous: /balance anterior|saldo anterior|balance previo|balance pague inmediatamente/,
    payments: /\bpagos?\b/,
    total: /total a pagar|cantidad total adeudada/,
    deposit: /deposito/,
    period: /periodo/,
    issued: /fecha de (la )?factura|fecha de emision|fecha de expedicion/,
    due: /vencimiento|fecha limite|vence/,
    account: /n[ou]m(ero)?\.? de (la )?cuenta/,
    cycle: /\bciclo\b/,
    tariff: /\btarifa\b/,
    address: /direcci?on (de|del) servicio|lugar de servicio/,
    meterHead: /consumo kwh dias|contador/,
    historyHead: /historial de consumo/,   // page 4: the 13-month chart's heading
    costPerKwhHead: /costo por kwh/,       // page 4: the cost line's heading
    sameMonthLastYear: /mismo mes/,
    prevMonth: /mes anterior/
  }
};

if (typeof module !== 'undefined') module.exports = Profile;
