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
      id: 'nepr-reference-home',
      kwhPerMonth: 800,
      what: 'The monthly consumption the Puerto Rico Energy Bureau (NEPR) uses for an unsubsidised residential customer when it reports the bill impact of its quarterly fuel and purchased-power orders. A reference value used in regulatory orders, not a measured island-wide average.',
      source: 'Negociado de Energía de Puerto Rico, Resolución y Orden, case NEPR-MI-2020-0001 (quarterly reconciliation), as reported by Metro Puerto Rico',
      url: 'https://www.metro.pr/noticias/2026/09/30/negociado-de-energia-aprueba-aumento-de-42-en-la-factura-de-luz-de-un-cliente-residencial/',
      date: '2026-09-30',
      alsoSeen: [
        {
          source: 'Negociado de Energía de Puerto Rico, Resolución y Orden for Apr–Jun 2026, as reported by WAPA.tv',
          url: 'https://wapa.tv/noticias/locales/m-s-cara-la-factura-de-luz-a-partir-de-abril-negociado-de-energ-a/article_361973fe-33ac-4c5d-a4f7-1af0572988fd.html',
          date: '2026-03-27'
        }
      ],
      retrieved: '2026-11-03'
    }
  ],
  /** The row the Consumption chart draws. */
  benchmark: 'nepr-reference-home',
  /** Days in an average month, to turn kWh a month into kWh a day. */
  daysPerMonth: 365.25 / 12
};
