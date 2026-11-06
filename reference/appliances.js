/* EnergíaPR — reference/appliances.js
 * The Big Consumers table (DESIGN.md §5.6, Q6): typical watts and typical yearly use of the appliances that use the
 * most electricity in a home. Every number carries its source (CLAUDE.md §7). Edited by hand. JavaScript, not JSON,
 * so the app also works when index.html is opened from disk.
 *
 * Two kinds of source, because no official Puerto Rico table of yearly use per appliance was found:
 * - kwhYear: U.S. EIA, Residential Energy Consumption Survey (RECS) 2020, tables CE5.3a/CE5.3b, "kWh per household
 *   using the end use". RECS covers the 50 states and DC, NOT Puerto Rico: the app says so, and lets people set
 *   their own hours.
 * - watts: the University of Puerto Rico–Mayagüez Agricultural Extension Service guide (Aug 2025), the only Puerto
 *   Rico table found; it is written for sizing a generator. Where it has no row (or a doubtful one), Virginia
 *   Cooperative Extension pub. 2901-9014 (2009), using the low end of its range.
 * Default hours a day are derived: kwhYear ÷ 365 × 1000 ÷ watts. Where hours a day don't describe how an appliance
 * uses power (a fridge cycles on its own; lighting is the whole home), there is no slider: kwhYear is used as is.
 */
const APPLIANCES = {
  format: 'appliances',
  checked: '2026-11-06',
  sources: {
    recs: { label: 'U.S. EIA, RECS 2020, tables CE5.3a and CE5.3b, kWh per household using the end use (U.S. homes; Puerto Rico not surveyed)',
      url: 'https://www.eia.gov/consumption/residential/data/2020/c&e/pdf/ce5.3a.pdf',
      url2: 'https://www.eia.gov/consumption/residential/data/2020/c&e/pdf/ce5.3b.pdf' },
    uprm: { label: 'UPRM Agricultural Extension Service, guide to choosing a home generator in Puerto Rico (Aug 2025), tables 3.1–3.3',
      url: 'https://www.uprm.edu/sea/wp-content/uploads/sites/351/2025/10/Guia-para-la-seleccion-y-manejo-de-generadores-electricos-en-situacion-de-emergencia-para-residencias-en-PR.pdf' },
    vt: { label: 'Virginia Cooperative Extension, pub. 2901-9014, Estimating Appliance and Home Electronic Energy Use (2009)',
      url: 'https://vtechworks.lib.vt.edu/server/api/core/bitstreams/a283e5b3-4ce7-4b23-b7b3-7dbaea0e6e6e/content' },
    doeLight: { label: 'U.S. DOE fact sheet DOE/EE-2465, Lighting',
      url: 'https://www.energy.gov/sites/default/files/2021-08/ES-EE%20Lighting_080921.pdf' },
    careep: { label: 'CARILEC CAREEP, Top Twenty Energy Efficiency Tips for Caribbean Households',
      url: 'https://careep.carilec.org/wp-content/uploads/2022/11/CAREEP-TopTwenty-Energy-Efficiency-EE-measures-_tips-for-Caribbean-households-Fv.pdf' }
  },
  // In order of typical yearly use (RECS). have: shown as in the home by default. slider: hours a day can be set.
  items: [
    { id: 'waterHeater', kwhYear: 2706, kwhSource: 'recs', kwhRow: 'Water heating',
      watts: 4500, wattsSource: 'vt', wattsNote: '40-gallon tank, 4,500–5,500 W (low end used)', slider: true, have: true, tip: 'careep' },
    { id: 'poolPump', kwhYear: 2384, kwhSource: 'recs', kwhRow: 'Pool pumps',
      watts: null, wattsSource: null, wattsNote: 'No sourced wattage found', slider: false, have: false, tip: null },
    { id: 'airConditioner', kwhYear: 2318, kwhSource: 'recs', kwhRow: 'Air conditioning',
      watts: 1000, wattsSource: 'uprm', wattsNote: 'Mini-split, 12,000 BTU', slider: true, have: true, tip: 'careep' },
    { id: 'dehumidifier', kwhYear: 999, kwhSource: 'recs', kwhRow: 'Dehumidifiers',
      watts: 785, wattsSource: 'vt', wattsNote: '785 W', slider: true, have: false, tip: null },
    { id: 'dryer', kwhYear: 680, kwhSource: 'recs', kwhRow: 'Clothes dryers',
      watts: 1800, wattsSource: 'vt', wattsNote: '1,800–5,000 W (low end used)', slider: true, have: true, tip: null },
    { id: 'lighting', kwhYear: 654, kwhSource: 'recs', kwhRow: 'Lighting (whole home)',
      watts: 14, wattsSource: 'uprm', wattsNote: 'One LED lamp: 14 W', slider: false, have: true, tip: 'doeLight' },
    { id: 'fridge', kwhYear: 617, kwhSource: 'recs', kwhRow: 'Refrigerators (most-used)',
      watts: 700, wattsSource: 'uprm', wattsNote: '18–20 cu ft, running watts', slider: false, have: true, tip: null },
    { id: 'stove', kwhYear: 290, kwhSource: 'recs', kwhRow: 'Cooking',
      watts: 2100, wattsSource: 'uprm', wattsNote: 'Electric stove', slider: true, have: true, tip: null },
    { id: 'ceilingFan', kwhYear: 226, kwhSource: 'recs', kwhRow: 'Ceiling fans',
      watts: 65, wattsSource: 'vt', wattsNote: '65–175 W (low end used)', slider: true, have: true, tip: null },
    { id: 'tv', kwhYear: 210, kwhSource: 'recs', kwhRow: 'Televisions (most-used)',
      watts: 85, wattsSource: 'uprm', wattsNote: '42-inch LED', slider: true, have: true, tip: null },
    { id: 'microwave', kwhYear: 107, kwhSource: 'recs', kwhRow: 'Microwaves',
      watts: 1500, wattsSource: 'uprm', wattsNote: '1,500 W', slider: true, have: true, tip: null },
    { id: 'washer', kwhYear: 69, kwhSource: 'recs', kwhRow: 'Clothes washers',
      watts: 500, wattsSource: 'uprm', wattsNote: '500 W', slider: true, have: true, tip: null }
  ]
};
