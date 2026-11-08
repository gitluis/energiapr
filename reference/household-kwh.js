/* EnergíaPR — reference/household-kwh.js
 * Cited reference consumption for the benchmark line on the Consumption chart (DESIGN.md §5.2, Q6, Q21).
 * Every row carries its source, date and when it was retrieved (CLAUDE.md §7). Maintained by hand.
 * JavaScript rather than JSON so the app also runs from file:// (same reason as js/i18n/).
 */
'use strict';

var Reference = window.Reference || {};
window.Reference = Reference;

Reference.householdKwh = {
  rows: [
    {
      id: 'eia-pr-residential-2023-2024',
      // Mean of the two years' kWh per residential customer a month: 2023 ≈ 447.2, 2024 ≈ 472.9 → ≈ 460.
      // tools/check_calc.js recomputes it from the figures below.
      kwhPerMonth: 460,
      what: 'Electricity sold per Puerto Rico residential customer, 2023 and 2024 averaged: each year, residential sales ÷ residential customers ÷ 12. It is billed sales, so homes with rooftop solar pull it down, and every residential account counts, small apartments included. Derived from two EIA figures; not an average EIA publishes.',
      years: [
        { year: 2023, salesMWh: 7402045, customers: 1379341 },
        { year: 2024, salesMWh: 7853014, customers: 1383774 }
      ],
      source: 'U.S. Energy Information Administration, Electric Power Annual: Puerto Rico Table 12.2 (sales to ultimate customers by sector, MWh) and Table 12.1 (number of ultimate customers by sector)',
      url: 'https://www.eia.gov/electricity/annual/html/epa_12_02.html',
      url2: 'https://www.eia.gov/electricity/annual/html/epa_12_01.html',
      retrieved: '2026-11-06'
    }
  ],
  /** The row the Consumption chart draws (owner, 2026-11-06: the EIA 2023–24 average, replacing NEPR's 800-kWh reference home). */
  benchmark: 'eia-pr-residential-2023-2024',
  /** Days in an average month, to turn kWh a month into kWh a day. */
  daysPerMonth: 365.25 / 12
};
