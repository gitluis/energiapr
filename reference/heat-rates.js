/* EnergíaPR — reference/heat-rates.js
 * Assumptions for the Fuel Check's "Estimate" band (DESIGN.md §5.5, Q5): how much fuel a power plant burns per kWh
 * (heat rate) and how much heat a unit of fuel holds. Every number carries its source and date (CLAUDE.md §7).
 * Edited by hand. JavaScript, not JSON, so the app also works when index.html is opened from disk.
 */
const HEAT_RATES = {
  format: 'heat-rates',
  checked: '2026-11-06',
  /* Full-load tested heat rates, U.S. average, weighted by net summer capacity (Btu per kWh generated). */
  heatRates: {
    oilSteam: {
      value: 10319, unit: 'Btu/kWh', year: 2025,
      label: 'Petroleum, steam generator',
      source: 'U.S. EIA, Electric Power Annual, Table 8.2 "Average Tested Heat Rates by Prime Mover and Energy Source"',
      url: 'https://www.eia.gov/electricity/annual/html/epa_08_02.html'
    },
    gasCombinedCycle: {
      value: 7535, unit: 'Btu/kWh', year: 2025,
      label: 'Natural gas, combined cycle',
      source: 'U.S. EIA, Electric Power Annual, Table 8.2 "Average Tested Heat Rates by Prime Mover and Energy Source"',
      url: 'https://www.eia.gov/electricity/annual/html/epa_08_02.html'
    },
    oilGasTurbine: {
      value: 13145, unit: 'Btu/kWh', year: 2025,
      label: 'Petroleum, gas turbine',
      source: 'U.S. EIA, Electric Power Annual, Table 8.2 "Average Tested Heat Rates by Prime Mover and Energy Source"',
      url: 'https://www.eia.gov/electricity/annual/html/epa_08_02.html'
    }
  },
  /* Heat content of the fuels whose prices are per barrel or per gallon. */
  heatContent: {
    residual: {
      value: 6.287, unit: 'MMBtu/bbl',
      label: 'Residual fuel oil (No. 6)',
      source: 'U.S. EIA, Monthly Energy Review, Appendix A, Table A1 (September 2026 edition)',
      url: 'https://www.eia.gov/TOTALENERGY/data/monthly/pdf/mer_A_FULL.pdf'
    },
    heatingOil: {
      value: 0.1385, unit: 'MMBtu/gal',
      label: 'Heating oil (No. 2), 138,500 Btu per gallon',
      source: 'U.S. EIA, Energy Explained, Units and calculators',
      url: 'https://www.eia.gov/energyexplained/units-and-calculators/'
    }
  },
  /*
   * No. 6 residual fuel oil has no current monthly price: EIA suspended the surveys behind it (EIA-782A and
   * EIA-782C) after an IT systems failure in June 2022, and proposed eliminating them in November 2024. Its refiner
   * price table ends in March 2022. The Fuel Check therefore prices residual fuel oil at Brent crude's price per
   * barrel, an assumption shown in the app.
   */
  residualPrice: {
    stand_in: 'brent',
    note: 'EIA residual fuel oil prices suspended since 2022 (EIA-782A/C); Brent crude per barrel used instead',
    sources: [
      { label: 'EIA press release, May 16, 2023', url: 'https://www.eia.gov/pressroom/releases/press532.php' },
      { label: 'EIA Monthly Energy Review, Table 9.5 (last data: March 2022)', url: 'https://www.eia.gov/TOTALENERGY/data/monthly/pdf/sec9_7.pdf' },
      { label: 'Federal Register, Nov 20, 2024 (proposed elimination)', url: 'https://govinfo.gov/content/pkg/FR-2024-11-20/pdf/2024-27071.pdf' }
    ]
  },
  /* Gas shipped to Puerto Rico as LNG costs more than Henry Hub; no official per-MMBtu figure was found, so the
     default adds nothing and the app says so. Editable in the app. */
  gasShipping: { value: 0, unit: 'USD/MMBtu', source: null }
};
