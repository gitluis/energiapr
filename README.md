# EnergíaPR — Understand your electricity bill

> A zero-install, browser-native dashboard for Puerto Rico households. Drop in your electricity bills, see where every dollar goes, and learn whether you are being read or guessed.

**Version:** v0.13.0 (in development) &nbsp;·&nbsp; **Stack:** Vanilla JS, HTML, CSS &nbsp;·&nbsp; **Install:** None &nbsp;·&nbsp; **Languages:** English, Español (follows the browser on a first visit)

---

## What it will do

Load one or two years of residential electricity bills and get, in plain language:

- **Consumption over time** — kWh per month and per day, trends, seasonality, year-over-year.
- **Estimated vs. actual readings** — which bills were guessed, whether a catch-up month followed, and what that cost you.
- **Base energy by tier** — usage below and above the bill's tier threshold, with their averages separately and together.
- **Every charge explained** — the fixed charge, the base energy charges and every *rider* (fuel, purchased power, subsidies, municipal and efficiency charges, temporary charges), with why the regulator lets the utility bill them and what changed when rates changed.
- **Fuel check** — your fuel charge against oil, diesel, residual fuel and natural gas market prices over the last 2–3 years, with the lag it follows them by.
- **Big consumers** — the top 10 electricity users in a Puerto Rico home and what each costs *at your own rate*.

Your bills never leave your browser. There is no server, no account, no upload. The app never stores your name, address, account number or meter number: to recognise a bill you already added it keeps a one-way code made from the account number, and that code stays in your browser too.

## Status

Building. The foundation (app shell, data layer, calculations, Simple/Detailed switch, definitions panel, sample loading), Settings, Home and **PDF import** (your bill is read in the browser and shown for review before it is saved) are in, plus a **Bill Preview** page (Settings → Privacy, the welcome card or the footer) that shows, on a redrawn example bill, what the app uses from a bill, what it turns into a code and what it never reads (there is no server: what it saves stays in your browser); Consumption and Readings land next, one PR each. Open `index.html` and choose "Try with sample bills" or add the PDF of a LUMA bill. Read `docs/DESIGN.md` for the functional design, `docs/VISUAL-DESIGN.md` for the visual design (locked for Home, Consumption and Readings), `docs/BILL-FORMATS.md` for the supported utility profiles (v1: **LUMA Energy, Puerto Rico**, including its July 2026 rate change), and `docs/OPEN-QUESTIONS.md` for owner decisions. `samples/` has 24 synthetic bills (Oct 2024 → Oct 2026, both bill formats) for development and testing. Hosted on GitHub Pages once the app exists.

## Repository layout

See `CLAUDE.md` §3.

## Contributing / workflow

Every change goes through its own branch and pull request, with a `CHANGELOG.md` entry. See `CLAUDE.md` §0.

---

*EnergíaPR v0.13.0 — personal project, MIT License (see `LICENSE`). Not affiliated with any utility, generator or regulator, including LUMA Energy, PREPA/AEE, Genera PR and the Negociado de Energía de Puerto Rico.*
