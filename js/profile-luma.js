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
  advocate: { short: 'OIPC', name: 'Oficina Independiente de Protección al Consumidor', url: 'https://oipc.pr.gov' }
};
