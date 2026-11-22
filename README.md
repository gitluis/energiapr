# EnergíaPR

Understand your Puerto Rico electricity bill: how much power you use, how the price changed, and whether your meter was really read or the bill was estimated.

**Version:** v0.12.1 &nbsp;·&nbsp; **Stack:** Vanilla JS, HTML, CSS &nbsp;·&nbsp; **Install:** None &nbsp;·&nbsp; **Languages:** English, Español (follows the browser on a first visit)

## What it does

Add your electricity bills (PDF) or try the example bills, and see in plain language:

- **Home** — last month's use and charges, compared with the month before and the same month last year, plus flags for estimated bills, missing months, the fuel charge's share and rate changes.
- **Consumption** — kWh per month and per day, your highest and lowest months, the trend, the summer AC season and a typical Puerto Rico home for comparison.
- **Readings** — which bills were read and which were estimated, the catch-up bill that follows an estimate, and whether that cost you anything.
- **Fuel Check** — what each kWh paid for fuel on your latest bill, how that changed since 3 months ago and since last year, and the fuel charge bill by bill. More of this page is on the way.

Your bills never leave your browser. There's no server, no account and nothing is uploaded. The app never stores your name, address, account number or meter number: to recognise a bill you already added it keeps a one-way code made from the account number, and that code stays in your browser too.

## Status

In development, before the first usable release (1.0.0). Built so far: **Home**, **Consumption**, **Readings**, a first **Fuel Check** card, **Settings** and **Latest changes** (what changed in recent versions, grouped by the day they came out, linked from the footer), plus **PDF import** (a bill is read in the browser and shown for review before it is saved), the **Explain** button and the **Word guide**. Bills are supported from one utility, **LUMA Energy (Puerto Rico)**, in both of its formats (before and after the July 2026 rate change).

The app is live at **[mienergiapr.com](https://mienergiapr.com)**, behind a sign-in for now (below). It also runs by opening `index.html` in a browser; either way, choose **Try with example bills** or **Add your bills** with the PDF of a LUMA bill. `samples/` has the 24 synthetic example bills (Oct 2024 → Oct 2026, both bill formats) used for development and testing, also as watermarked example PDFs in `samples/pdf/` for trying **Add your bills** without a bill of your own.

## Hosting

Every merge to `master` publishes the app to GitHub Pages through `.github/workflows/deploy-pages.yml`, at its own domain, so the app has its own origin and no other Pages site can reach what it saves in the browser. Only the files the app loads are published (`index.html`, `js/`, `fonts/`, `reference/`, `fuel-prices/` and `samples/bills.json`): never the docs, the tools, the per-month samples or a PDF. Opening `index.html` locally keeps working.

For now the site sits behind **Cloudflare Access**: visitors sign in with an email on the owner's list and a one-time code. It is a gate, not secrecy: GitHub's servers can still be reached directly, which is fine because the site holds only the app and the example bills, never anyone's bills. Deleting the Access application opens the site to everyone. To let someone in, add their email to the Access application's Allow policy; the Free plan counts up to 50 people who sign in.

The owner switched it on (2026-11-19) with these one-time steps, in this order; they stay here for setting it up again:

1. Register the domain and point its DNS at GitHub Pages (GitHub's docs: *Managing a custom domain for your GitHub Pages site*), with Cloudflare's proxy **off** (grey cloud) so GitHub can issue the certificate. A Pages site takes one custom domain, so any other domain for the app is a redirect at the DNS provider, not a second site.
2. **Settings → Pages:** set **Source** to **GitHub Actions**, enter the custom domain, and tick **Enforce HTTPS** once GitHub has issued the certificate.
3. **Cloudflare:** in Zero Trust, add a self-hosted Access application for the domain and `www` with an Allow policy listing the permitted emails (one-time PIN login). Add a second self-hosted application for the path `.well-known/acme-challenge/*` on the domain with a **Bypass** policy for **Everyone**, so Let's Encrypt can reach GitHub when the certificate is renewed (every few months); nothing is published at that path, so it opens nothing else, and without it renewal fails behind the sign-in. Set **SSL/TLS** to **Full (strict)**, then switch the domain's DNS records to **Proxied** (orange cloud). GitHub's DNS check may then report a failure; that is expected. If renewal still fails (**Settings → Pages** reports a certificate problem, or visitors get a Cloudflare 526 error), switch the records back to DNS only until the certificate is renewed (the sign-in is off meanwhile), then to Proxied again.
4. **Settings → Secrets and variables → Actions → Variables:** add `DEPLOY_PAGES` with the value `true`.
5. Run **Deploy to GitHub Pages** from the Actions tab (or merge a pull request) and open the domain: it asks you to sign in first.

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

*EnergíaPR v0.12.1 — personal project, MIT License (see `LICENSE`). Not affiliated with any utility, generator or regulator, including LUMA Energy, PREPA/AEE, Genera PR and the Negociado de Energía de Puerto Rico.*
