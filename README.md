# EnergíaPR

Understand your Puerto Rico electricity bill: how much power you use, how the price changed, and whether your meter was really read or the bill was estimated.

**Version:** v0.8.1 (in development) &nbsp;·&nbsp; **Stack:** Vanilla JS, HTML, CSS &nbsp;·&nbsp; **Install:** None &nbsp;·&nbsp; **Languages:** English, Español (follows the browser on a first visit)

## What it does

Add your electricity bills (PDF) or try the example bills, and see in plain language:

- **Home** — last month's use and charges, compared with the month before and the same month last year, plus flags for estimated bills, missing months, the fuel charge's share and rate changes.
- **Consumption** — kWh per month and per day, your highest and lowest months, the trend, the summer AC season and a typical Puerto Rico home for comparison.
- **Readings** — which bills were read and which were estimated, the catch-up bill that follows an estimate, and whether that cost you anything.
- **Costs** — where the money on each bill goes, piece by piece, what changed with the latest rate change, and what each charge is and why it can be charged.

Your bills never leave your browser. There's no server, no account and nothing is uploaded. The app never stores your name, address, account number or meter number: to recognise a bill you already added it keeps a one-way code made from the account number, and that code stays in your browser too.

## Status

In development, before the first usable release (1.0.0). Built so far: **Home**, **Consumption**, **Readings**, **Costs**, **Fuel Check** and **Settings**, plus **PDF import** (a bill is read in the browser and shown for review before it is saved), the **Explain** button and the **Word guide**. Bills are supported from one utility, **LUMA Energy (Puerto Rico)**, in both of its formats (before and after the July 2026 rate change).

The app isn't hosted yet. Open `index.html` in a browser, then choose **Try with example bills** or **Add your bills** with the PDF of a LUMA bill. `samples/` has the 24 synthetic example bills (Oct 2024 → Oct 2026, both bill formats) used for development and testing.

## Docs

- `docs/DESIGN.md` — what each page shows and how the app reasons about a bill. Pages not built yet are described at the end, under **Not built yet**.
- `docs/VISUAL-DESIGN.md` — the visual design: colours, type, components and screen layouts.
- `docs/BILL-FORMATS.md` — supported utility profiles (LUMA Energy, Puerto Rico), with public tariff rates only.
- `docs/OPEN-QUESTIONS.md` — the owner's decisions, dated, and what is still open.

## Repository layout

See `CLAUDE.md` §3.

## Contributing / workflow

Every change starts as an issue and goes through its own branch and pull request, with a `CHANGELOG.md` entry. See `CONTRIBUTING.md`.

---

*EnergíaPR v0.8.1 — personal project, MIT License (see `LICENSE`). Not affiliated with any utility, generator or regulator, including LUMA Energy, PREPA/AEE, Genera PR and the Negociado de Energía de Puerto Rico.*
