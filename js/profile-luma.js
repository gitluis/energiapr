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
  objectionLaw: 'Ley 57-2014',
  regulator: { short: 'NEPR', name: 'Negociado de Energía de Puerto Rico', url: 'https://energia.pr.gov' },
  advocate: { short: 'OIPC', name: 'Oficina Independiente de Protección al Consumidor', url: 'https://oipc.pr.gov' },
  // Who runs the public power plants and who owns the assets (docs/BILL-FORMATS.md, LUMA profile).
  generator: 'Genera PR',
  owner: 'PREPA (AEE)',
  // Rate changes and the date bills started using them. Format follows the issue date: bills issued from
  // Jul 1 2026 use F2 for the whole period (BILL-FORMATS.md F2, Q15). Used for the Costs switchover note.
  rateChanges: [{ effective: '2026-07-01', format: 'F2' }]
};
