# EnergíaPR Changelog

All notable changes to EnergíaPR are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

---

## [X.Y.Z] — YYYY-MM-DD

### Fuel Check
- **Fuel Check page** (`js/views-fuel.js`, `js/i18n/fuel.js`, Fuel Check CSS and script slots in `index.html`), following `docs/DESIGN.md` §5.5 and the new `docs/VISUAL-DESIGN.md` §8.5, with Explain off and on:
  - **Key numbers**: the latest fuel charge, its change since the first bill, Brent's change over the same months, and whether the charge follows oil prices (the delay 0–4 months that matches best, in words; needs 12 bills).
  - **Your fuel charge vs fuel prices**: every line indexed to 100 at the first bill. The fuel charge and Brent by default; "Compare with" toggles add the purchased-power charge, natural gas (Henry Hub), diesel (No. 2) and WTI. A "Why Brent crude?" note under the chart, in Simple and Detailed, says Brent stands in for the residual fuel oil the plants burn.
  - **What the fuel would cost at market prices** ("Estimate"): the fuel charge over a range between an efficient gas plant and an oil plant at each month's prices, with counts of bills inside, above and below it. Every assumption is shown, sourced and editable, with a reset.
  - **What this can and can't prove**, with links to the regulator and the consumer advocate; **Show the monthly figures**.
- **Settings**: a "Fuel price data" card with the months covered and when they were checked (`js/views-settings.js`).

### Technical
- **Fuel prices** (`fuel-prices/eia-monthly.js`): 36 months (Nov 2023 → Oct 2026) of EIA monthly averages for Brent, WTI, New York Harbor No. 2 heating oil and Henry Hub, with provenance; diesel is published through Aug 2026. JavaScript rather than JSON, so the page also works when opened from disk.
- **Refresh script** (`tools/fetch_fuel_prices.py`): rebuilds that file from FRED, which republishes the EIA series as plain CSV with no key.
- **Assumptions** (`reference/heat-rates.js`): EIA 2025 tested heat rates (oil steam 10,319, gas combined cycle 7,535 Btu/kWh), residual fuel oil's heat content (6.287 MMBtu/bbl), and why Brent stands in for residual fuel oil, each with its source.
- **Calculations** (`js/calc.js`): `billMonth`, `riderRate`, `marketAt`, `indexed`, `corr`, `fuelLag` and `impliedFuelCost`, checked in `tools/check_calc.js` (including a rider built two months behind Brent, which must come out as a 2-month delay).
- **Profile** (`js/profile-luma.js`): Puerto Rico's generation by fuel, fiscal year 2022 (EIA).
- **Charge-group colours** (`index.html`): the same tokens as Costs, for the fuel and purchased-power lines.

### Docs
- `docs/DESIGN.md`: Latest changes moves to §5.7 and the privacy pages to §5.8 (Costs §5.4, Fuel Check §5.5, Settings §5.6); §12 renumbers (Big Consumers §12.1), and the references follow.
- **`docs/DESIGN.md` §5.5, §5.7, §6, §8**: one chart with toggles instead of two, Brent for residual fuel oil, coal not yet sourced, the estimate as a range, the delay thresholds, fuel data as JavaScript.
- **`docs/BILL-FORMATS.md`** (LUMA profile, generation mix): sourced shares, which plants burn what, the coal deadline, and why there is no residual price.
- **`docs/VISUAL-DESIGN.md`**: §8.5 Fuel Check (the privacy pages move to §8.6), two charts in §7, the charge-group colours in §5.1. **`CLAUDE.md` §3**: the data files' names.
- **`docs/OPEN-QUESTIONS.md`**: Q4 (residual and coal) and Q20.
- **Latest changes** (`js/latest-changes.js`): a line for the Fuel Check page, in #32's unversioned entry while this PR is stacked on it (only one unversioned entry is allowed, `tools/check_app.py`); it becomes this PR's own entry when #32 merges and this branch syncs.

---

## [X.Y.Z] — YYYY-MM-DD

### Costs
- **Costs page** (`js/views-costs.js`, `js/i18n/costs.js`, Costs CSS and script slots in `index.html`), following `docs/DESIGN.md` §5.4 and §7 and the new `docs/VISUAL-DESIGN.md` §8.4, with Explain off and on:
  - **This bill, piece by piece**: a doughnut of the selected bill's charges in five pieces (base energy, fuel, purchased power, subsidies and other, fixed charge), the same five the bill's own pie prints, with each piece's $ and %. A **Bill** picker (or a tap on a bar in the chart below) shows another bill; the latest is shown by default.
  - **Fuel + purchased power**: the share of the bill that goes to the two riders the regulator resets every quarter, with a share bar.
  - **Flags**, only when true: charges that started or ended (in the samples, the two temporary riders, Sep 2025 → Jun 2026).
  - **Where the money went**: one stacked bar per bill (last 24) in the same five pieces, with the rate-change band and the corrected outline round the whole bar. Hovering (or tapping) a bar shows the bill's total and every piece's $ and %, base energy first, with a footer on a corrected bill.
  - **What changed** for the latest rate change: the same kWh priced with the old and the new rates, the same two %s Home shows, every rate before and after behind "Show …", and the **switchover note** when a bill was billed wholly at the new rates although part of its period came before the change (samples: 20 of 30 days, a day-by-day split ≈ $5.75 less, as `tools/check_calc.js` checks).
  - **Each charge, explained**: one card per line item on any bill, biggest first, with its current rate, a sparkline of its rate on every bill, "Changes every quarter" / "Since" / "Ended" chips and a one-line meaning; Detailed adds who gets the money, how often it changes and the average.
  - **Why can they charge this?** (collapsed). There is no per-bill table: the chart's tooltip carries each bill's amounts (design locked by @gitluis on 2026-11-09).

### Technical
- **Calculations** (`js/calc.js`): `Calc.breakdown`, `Calc.lineItems`, `Calc.compareRates` and `Calc.switchover`, checked in `tools/check_calc.js` (pieces add up to every bill; line items that start and end; the switchover split).
- **Charge-group colours** (`index.html` tokens `--c-base`, `--c-fuel`, `--c-purchased`, `--c-other`, `--c-fixed`): a categorical set whose order passed a colour-blindness check of neighbouring pairs; recorded in `docs/VISUAL-DESIGN.md` §5.1.
- **Profile** (`js/profile-luma.js`): the generator, the asset owner and the Jul 1 2026 rate change's effective date, for the Costs copy and the switchover note.
- **Browser checks** (`tools/check_app.py`): Costs must show the latest bill's charges; the stacked chart's tooltip must show every bill's total and its five pieces with $ and %, with a footer only on a corrected bill; the per-bill table must be gone.

### Docs
- **`docs/DESIGN.md` §5.4, §6**: the five pieces used everywhere on Costs (both base tiers as one), sparklines as the rate history, the What changed and switchover method; two rows in the calculations table.
- **`docs/VISUAL-DESIGN.md`**: §8.4 Costs (the privacy pages move to §8.5), four Costs charts in §7, the charge-group colours in §5.1.
- **`docs/OPEN-QUESTIONS.md` Q20**: Costs, Fuel Check and Big Consumers are built from the existing system and approved in their PRs; the Costs design is locked (2026-11-09).
- **Latest changes** (`js/latest-changes.js`): this release's entry. `docs/DESIGN.md`: Latest changes moves to §5.6 and the privacy pages to §5.7, since Costs takes §5.4 and Settings §5.5; §12 renumbers (Fuel Check §12.1, Big Consumers §12.2), and the references follow.

## [1.2.0] — 2026-12-06

### Added
- **First-visit tips** (#157; `js/tour.js`, `js/i18n/tour.js`): a short tour explains the controls one at a time, each ringed in blue with a card ("1 of 2", ×, **Skip tips**, **Back**, **Next** / **Done**). Desktop: **Add bills**, **Explain** (the light bulb), the **data tag** and the **gear menu**. Phones (#213): Add bills, Explain, **the pages** (the bottom bar: "Tap a page down here to move between them. The page you're on is in the dark circle." / "Toca una página aquí abajo para moverte entre ellas. La página en la que estás está en el círculo oscuro.") and the gear; phones show no data tag. A first visit, on the welcome screen, shows the cards that need no bills (Add bills on the welcome card's blue button, the pages on phones, the gear); the first time bills are on screen it picks up with the rest. Someone who already has bills sees all four at once; someone who finished at one width sees only the other width's card later. On desktop the card hangs under the control; on phones it is a sheet just above the bottom bar, and the pages step's ring stays on the fixed bar as the page scrolls. In English and Spanish. Not on the PDF review page, the bill editor or the privacy pages (where it hides and comes back after; `Tour.away()`), and not while a Latest changes tip is showing (#153).
- **The ring stays on its control** when the page moves without a re-render (fonts loading, a late image, staging's bar above the app or its Edit panel beside it); before, it stayed where the control had been. On desktop the card also keeps inside the page, not just the window, so it doesn't slide under something beside it. On phones a control the sheet would cover, such as the welcome card's Add bills on a short screen or under staging's bar, is scrolled above the sheet, and the page gets the sheet's height as room at its foot while it's open.
- **Stays until closed**: clicks elsewhere and other pages leave the card open; only Done, Skip tips, × and Esc close it. Done saves the cards shown; Skip tips, × and Esc stop every tip. With the gear menu or the Word guide open, Esc closes that first, and the card sits under them (and under toasts). One new saved setting, `tourSeen` (localStorage `utility-bills.tourSeen`, the cards seen); it is listed as **Tips seen** under Settings → Your data → **In this browser right now** and on its own enables **Erase data**, which removes it with the rest and starts the tips afresh, even mid-tour, so they show again after it; an Erase data that fails puts it back (`js/views-settings.js`).

### Docs
- `docs/DESIGN.md` §5.7 (what the tips say and when they show) and §5.4 (Tips seen under In this browser right now), and `docs/VISUAL-DESIGN.md` §4 (card, sheet and ring) and its principle 5 (the card's shadow); `CLAUDE.md` §3 lists the new files and the script order.

### Technical
- **Checks**: `tools/check_app.py` (`check_tour`) checks the welcome cards and the cards that follow with bills (desktop and phone, English and Spanish), all four for a visit that already has bills (desktop and phone), each step's ring on its control (the welcome card's Add bills; on phones the bottom bar, also after scrolling), that the phone card sits above the bar, that a click elsewhere and another page keep the tips open, that the review page, the bill editor and the privacy pages hide them and never start them, that the ring follows its control when the page moves without a render (a block above the app, a margin beside it) and that a phone's sheet doesn't cover the control it rings, that Skip tips, × and Esc stop every tip, that on the gear step the open gear menu sits over the card and the first Esc closes only the menu, and that Erase data clears them, also mid-tour (the welcome tips start afresh, nothing saved for the erased run) and puts `tourSeen` back when the delete fails; with no bills, the tips seen are listed in Settings and enable Erase data. Every other check runs with the tips off.

## [1.1.0] — 2026-12-06

### App shell (phones)
- **Page tabs in a bottom bar** (`index.html`, `js/ui.js` `UI.renderBottomBar`; #213): under 760 px the tabs leave the header for a bar fixed to the bottom of the screen, one item per tab with its icon (22 px) in a 36 px circle over its name (12 px). The current page's icon sits in the dark circle the desktop tabs use, its name in ink and bold, marked `aria-current="page"`; finger down shows a smaller grey circle, keyboard focus a 3 px blue ring, and switching fades the circle over (none with reduced motion). Items share the width by name length, so five names (with Costs and Fuel Check) fit whole at 320 px in English and Spanish. The bar pads by the phone's home-indicator strip (`env(safe-area-inset-bottom)`; the viewport tag gains `viewport-fit=cover`), about 6 px elsewhere; the page gets the same room at its foot and toasts sit above the bar, both from the bar's measured height (`--bar-h`, so larger text still clears it). With `viewport-fit=cover` the page also keeps clear of a notch in landscape (side insets on `body`) and the review page's pinned Save / Cancel clear the home indicator. The bar keeps its items when only the page changes, so the circle really fades over; a passive `touchstart` listener lets iOS show the finger-down circle. Settings, Latest changes and the three privacy pages keep it with no item marked, the privacy pages' bottom sheet opening just above it (`--bar-h`) and out of sight below it when shut; the review page and the bill editor have none (new `registerView` option `bottomBar: false`), their pinned Save / Cancel bars in that place.
- **Header: logo and name, Explain, Add bills, gear** (`index.html`, `js/ui.js`, `js/init.js`; #213): one row down to 320 px, each control a 44 px circle; the site name shows at every width (gaps shrink to 4 px at 340 px and narrower, so it fits with the December–January logo too). The menu button, the phone data tag and the rule that hid the name under 400 px are gone (`UI.toggleNav`, `UI._navOpen`, `#nav-toggle`, `#tag-phone`, `shell.menu`). The gear opens its menu as a sheet across the header's width.
- **Examples strip** (`js/ui.js` `UI.renderStrip`, `js/i18n/core.js`; #213): with the data tag gone on phones, a slim grey strip under the header shows while example bills are loaded: the orange ring, "Example bills" and an underlined "Add yours" ("Facturas de ejemplo" · "Añade las tuyas", new `shell.addYours`) that opens the file picker. Nothing with the person's own bills or on the review page. Desktop and tablet are unchanged.

### Docs
- `docs/VISUAL-DESIGN.md` §4 (phone header, examples strip, bottom bar) and §9; `docs/DESIGN.md` (principles); `CLAUDE.md` §3 (`js/ui.js`).

### Technical
- **Checks** (`tools/check_app.py`): new `check_phone_bar` at 390, 360 and 320 px in English and Spanish (one header row with the name, in order, no tag; the bar's items, names whole and the current one in the dark circle; a tap changes page without moving the header; the strip and its file picker; Settings, Latest changes, the privacy pages (their sheet above the bar, out of sight when shut), the bill editor and the review page; the footer clears the bar; five pages fit; no strip with the person's own bills; desktop unchanged). The phone-menu checks in the page loop become checks of the phone header and its gear sheet; the touch-screen data-tag check runs on a tablet (820 px); the December–January logo check asks for the name and every button inside the screen at 390 and 320 px.

---

## [1.0.0] — 2026-12-06

### Release
- **1.0.0, the first usable release** (#266; Q11, `CONTRIBUTING.md` §7): mienergiapr.com is open to everyone. Every item the 1.0.0 rule asks for is on `master`: the app is hosted at its own domain (#116); PDF import works for LUMA Energy bills in both formats, with the 13-month history printed on each bill; Home, Consumption, Readings, Settings and Latest changes are complete in English and Spanish; and the three privacy pages are live (#69). The sign-in comes off production in Cloudflare, not in the repository: the Access application **EnergíaPR Production** is deleted (the account doesn't block domains with no Access application, so the site opens). Staging is where changes are tried before they ship, so production doesn't keep a way back to the sign-in. Staging keeps its own.
- **Latest changes** (`js/latest-changes.js`): this version's entry announces 1.0.

### Technical
- **GitHub Releases from v1.0.0 on** (#284; `tools/release_versions.py`, `.github/workflows/tag-versions.yml`, now named **Tag and release versions**): after tagging, the workflow creates a GitHub Release for every tag from v1.0.0 on that has none, titled with the tag's message, with that version's `CHANGELOG.md` entry (read at the tagged commit) as its notes and a link to the live site; the newest is marked Latest. Pre-release v0.x tags never get one. Re-running creates no second Release; a tag with no `CHANGELOG.md` entry of its own, or whose Release `gh` fails to create, is skipped and fails the run, and the other tags are still released. The Release step also runs when the tagging step fails, so an existing tag never waits for a later run for its Release.
- **Checks** (`tools/check_release_versions.py`): throwaway repositories with a stub `gh`: no Release for v0.x tags, one for v1.0.0 with the right title and notes, nothing on a re-run, oldest first with only the newest Latest, a dry run, a tag with no entry, a Release `gh` fails to create (the next one is still created, no notes file left behind), and `-h`.

### Docs
- `CLAUDE.md` §2 (production open to everyone, its Access application deleted), §3 and §8, `docs/DESIGN.md` (Hosting), Q9 in `docs/OPEN-QUESTIONS.md`, `CONTRIBUTING.md` §7 (a release pull request takes 1.0.0 when the last item isn't a pull request; Tags: Releases are created by the workflow from v1.0.0 on), and `tools/check_live_hosts.py` (production no longer needs the token, and the Access sign-in on production now fails the check instead of leaving it not checked).

---

## [0.18.4] — 2026-12-05

### Technical
- **The all-rights-reserved notice on the live site** (#293; `index.html`, `tools/collect_app_files.sh`): `LICENSE` (#287) lived only in the private repository, so nothing the site served said all rights are reserved. `index.html` now opens, right after its doctype, with a comment holding `LICENSE`'s copyright line, its all-rights-reserved sentence, a pointer to the full terms and the third-party parts that keep their own licenses (Chart.js, pdf.js, Tabler Icons, the Atkinson Hyperlegible fonts), so it's the first thing view-source shows. `LICENSE` itself is now deployed with the app files as `LICENSE.txt`, so browsers show it rather than download it, on production (mienergiapr.com/LICENSE.txt) and staging; it's optional for branches made before it and required by `--release`, like the icon files. It joins the app-file lists in `.github/workflows/deploy-staging.yml` (`APP_FILES`), `tools/tag_versions.py` (`APP_FILES`) and `CONTRIBUTING.md` §7, so a change to it gets a version. Nothing visible changes.
- **Checks** (`tools/check_app.py`, `tools/check_staging_site.py`): `index.html`'s opening comment has `LICENSE`'s copyright line and all-rights-reserved sentence word for word, points to `LICENSE.txt` and names the third-party licenses; `LICENSE` is deployed as `LICENSE.txt`, and that name is checked against the ad-block list with the other served files; a branch without `LICENSE` builds a copy with no `LICENSE.txt`, and a release from it is refused.

---

## 2026-12-05 · #294

### Docs
- **Simpler README** (#292): the README now says only what the app is, the link to mienergiapr.com, what each page shows, how to try it, the repository at a glance, the docs, and a License section (all rights reserved, linking `LICENSE`). The version line, the status paragraph and the hosting and staging sections are gone from it.
- **Hosting setup out of the repository:** the README's Hosting and Staging sections are gone and not moved to another doc: how production and staging are set up in GitHub and Cloudflare isn't something contributors need. The deploy workflows say which repository variable switches each one on (and the secrets staging needs); `CLAUDE.md`, `docs/OPEN-QUESTIONS.md` and `tools/check_live_hosts.py` no longer point to the README for it.
- **No version in the README:** `CONTRIBUTING.md` §4, §5 and §7, `/draft-pr` and the pull request template's version check no longer list `README.md` among the places a version is set.

---

## 2026-12-05 · #288

### Docs
- **All rights reserved instead of the MIT License** (#287; `LICENSE`): EnergíaPR, its code and its website may no longer be copied, changed, distributed or sold without @gitluis's written permission. `LICENSE` keeps the copyright line and names the third-party parts that keep their own licenses: Chart.js (MIT), pdf.js (Apache-2.0), the Tabler Icons sparkles icon (MIT, `js/ui.js`) and the Atkinson Hyperlegible fonts (SIL OFL 1.1, `fonts/`). It also carries the same non-affiliation note as Settings → About and `README.md` (no utility, generator or regulator, including LUMA Energy, PREPA/AEE, Genera PR and the Negociado de Energía de Puerto Rico). `README.md`'s last line and the project tree in `CLAUDE.md` §3 follow, and `CONTRIBUTING.md` §1 says contributions are made on the same terms.

---

## 2026-12-05 · #291

### Workflow
- **Several sessions are listed as bullets** (`CLAUDE.md` §0, `CONTRIBUTING.md` §4, `.github/pull_request_template.md`, `/review-qa`, `/draft-pr`, `/new-issue`; #290): an issue or pull request that more than one different session worked on ends with `Sessions:` and one bullet per session, oldest first, instead of a second `Session:` line. A later session adds its link, and a session already listed isn't added again. One session keeps `Session: <link>`.
- **The "Generated by Claude Code" line is ignored** (`CLAUDE.md` §0, `/review-qa`; #289): Claude still never writes it, but no longer reads back, removes or reports one that the session's GitHub connection adds on save, which came back every time.

---

## 2026-12-05 · #285

### Technical
- **Staging cards: Closes lines written as links** (`tools/staging_prs.py`; #283): a start-page card now lists the issues a pull request closes when its description writes them as a link (`Closes [#151](…/issues/151)`) or a full issue URL, not only as `#N`, and in a numbered or `+` list too. A link counts by the issue its URL names. Cards for pull requests written that way showed no Closes line. A link to another repository's issue, a "Related to" line and a "close #N" mid-sentence still don't count.
- **Checks** (`tools/check_staging_site.py`): `staging_prs.py`'s Closes and Summary on a description with every way of writing a Closes line, without GitHub.

---

## 2026-12-04 · #278

### Technical
- **Live-site check for third-party hosts** (#229; `tools/check_live_hosts.py`): fetches the pages as mienergiapr.com and dev.mienergiapr.com serve them (production's app and staging's start page; `--url` adds others, such as a pull request's Live copy) and fails when one carries Cloudflare's Web Analytics beacon (`static.cloudflareinsights.com`, `/cdn-cgi/rum` or `data-cf-beacon`, in a script or that attribute, not in plain text such as a card on the staging start page), loads a script, stylesheet, icon, preload, image or frame from a host other than the page's own and the pinned jsDelivr CDN (`CLAUDE.md` §2), or redirects to another host. Cloudflare writes the beacon into the HTML as it serves it, so no browser is needed. Behind Cloudflare Access it sends the service token from `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` (never printed, and dropped on a redirect to another host); a page that answers with the sign-in is reported as not checked, never as passed (exit 0 clean, 1 failed, 2 not checked; a response cut short is not checked too). `--self-test` checks the rules on 14 built-in pages with no network. Run by hand: no workflow runs it.

### Docs
- `CLAUDE.md` §3 and §8 list the new check.

---

## [0.18.3] — 2026-12-03

### Footer
- **The footer's privacy link reads "Privacy"** (`js/ui.js`, `js/i18n/core.js`): the link on the right of the footer (every page) to privacy page 1, and the welcome card's fallback link when the close-up can't be drawn, now read **Privacy** / **Privacidad** instead of "What we use from a bill" / "Qué usamos de una factura" (new key `shell.privacyLink`). On phones it now fits on the footer's line instead of wrapping under it. The close-up card's heading keeps "What we use from a bill".

### Technical
- **Staging footer names the commit on older commits too** (`tools/make_staging_site.py`; #259): each staging copy runs its own commit's app code, so a commit from before the commit label showed "Preview · PR #N", or just "EnergíaPR vX.Y.Z" when older than the PR label, instead of "Staging · PR #N · abc1234". A copy whose `js/core.js` never reads `data-commit` now gets a few lines just before `js/init.js`: they replace `appLabel()` when the app has it (the footer and Settings → About), and otherwise set the footer's label every time the app redraws it and Settings → About's `set.about.version` string, in both languages. Copies with today's code, and Live, are left as they are. This also keeps `/review-qa`'s staging check from failing when a PR's latest commit shares an older commit's app.
- **Checks** (`tools/check_staging_site.py`): two builds with older footer code, one per label, each reading "Staging · PR #N · abc1234" in the footer and Settings → About, after a page change and in Spanish; a copy with today's code and Live don't get the fix.
- **Docs**: `README.md` (Staging); `docs/DESIGN.md` §5.6 and `docs/VISUAL-DESIGN.md` (the footer link's text); **Latest changes** (`js/latest-changes.js`): this version's entry (the footer link).

---

## 2026-12-03 · #276

### Technical
- **Staging: an All PRs button** (`tools/make_staging_site.py`; #274): the staging bar starts with a button back to the start page from any pull request and from Live. On a desktop it's a 36 px house icon styled like the Edit panel button; on a phone, a full-width row of its own with the words "All PRs" beside the icon. On the start page it has a blue border, is marked as the page you're on and isn't a link.
- **Staging start page: richer cards** (`tools/make_staging_site.py`, `tools/staging_prs.py`; #272): each card's number links to the pull request on GitHub (new tab), its title opens it on staging (so does a click anywhere else on the card), and under the title come the first paragraph of the description's Summary as plain text (three lines at most) and "Closes:" with a link to each issue. The "Opens at abc1234" line is gone. `staging_prs.py` reads them from the pull request it already fetches (`url`, `summary`, `closes`, from the lines that start with "Closes #N"); a list from before this change gives cards without them.
- **Staging pills** (`tools/make_staging_site.py`; #273): Draft is soft blue, on the cards and in the PR list. A pull request with no app change shows its Ready or Draft pill, greyed by its card or row; the No app change pill is gone, and the blue note still says it once the pull request is picked.
- **Staging on a phone: the Edit panel keeps only its button** (`tools/make_staging_site.py`; #275): while the panel is open, the bar hides All PRs, the PR box, the Commit list and the blue note, and shows them again when it closes. Desktop keeps the whole bar.
- **Checks** (`tools/check_staging_site.py`): the cards (links, Summary escaped, Closes, no Opens at, a list from before #272), the soft blue Draft and no No app change pill, All PRs on the start page, a pull request and Live, its place on desktop and phone, and the phone bar with the Edit panel open and closed.
- `README.md` (Staging), `CLAUDE.md` (§2, §3): the button, the cards and the pills.

---

## [0.18.2] — 2026-12-03

### Latest changes
- **Each change's text under its tag, on every screen** (#267), option A on the design canvas: on a computer, each line's tag now sits on its own row, with the version pill (and **Live**) on the right of the first tag's row, and the line's text runs full width under its tag, as phones already showed it. The text gets about 250 px more width on a computer, so it wraps less; the page gets taller (one tag row per line). A version whose only line is the general maintenance line gives the pill a row of its own above it, as on phones. Phones look the same. Lines of a version are 12 px apart, as on phones. `index.html` (the Latest changes slot: the desktop grid is gone, the phone rules apply everywhere), `js/views-changes.js` (comments only).

### Technical
- **Checks** (`tools/check_app.py`): the Latest changes layout check is the same at every width (the version on the first tag's row, to its right; each line's text full width and under its tag; a behind-the-scenes line under the version's row), replacing the desktop check for the pill's own column.

### Docs
- **`docs/DESIGN.md` §5.5** and **`docs/VISUAL-DESIGN.md`** (Latest changes tag, Version pill): one layout on every screen.

---

## 2026-12-02 · #265

### Technical
- **Staging bar: "PR" and "Commit" inside their boxes** (`tools/make_staging_site.py`; #262): the two labels move from the left of their boxes to inside them, in bold, before the pull request and the commit (alternative P on the staging design canvas). The PR box's label stays its `<label>`; the Commit button is named by its own text. The boxes are 40 px and 60 px wider on a desktop to keep the room for the title and the commit message. Phones keep their rows, with Edit on its own.
- **Checks** (`tools/check_staging_site.py`): both labels inside their boxes and naming them, on the start page, a pull request, Live, desktop and phone.
- `README.md` (Staging): the labels.

---

## 2026-12-02 · #270

### Fixed
- **Staging Edit panel: see-through colours** (`tools/staging_edit.js`; #269). A partly transparent text, background or border colour was read as solid. It now shows with how opaque it is ("accent at 50%", or "#123456 at 50% · new colour"), beside the property and in Before and After in the copied comment ("accent #1F5C9E at 50%"); no circle looks selected for it; and the readability warning blends it over what's behind it before comparing.

### Technical
- **Checks** (`tools/check_staging_site.py`): white text on a see-through blue over white reads "accent at 50%", selects no circle, warns, and keeps its transparency in Before; with a solid ink background the warning goes.

---

## 2026-12-02 · #264

### Technical
- **Staging note: what a commit with no app change changes** (`tools/make_staging_site.py`, `tools/staging_prs.py`; #261): the blue note under the staging bar keeps one line saying which app you're seeing, reworded ("This PR doesn't change app files. The app is the same as production, live at abc1234." · "Commit abc1234 doesn't change app files. The app is the same as the last app change, commit def5678."), and gains a second: what the pull request (no app change) or that one commit changes, in plain areas in a fixed order (PR number, Docs, Skills, Workflows, Templates, Tools, Samples, Design images, Changelog, Other), each listing its files on hover, with a link to the pull request's Files changed tab or to the commit on GitHub ("Files" / "Commit" on a phone). `staging_prs.py` now keeps the file lists it already fetched (plus each "Set PR number" commit's), and a list from before this change gives the first line alone.
- **Fix:** a commit that comes before any app change in its pull request (often its first) showed production's app, but the note said no commit in the pull request changes the app. It now names the commit: "Commit abc1234 doesn't change app files. The app is the same as production, live at def5678."
- **Checks** (`tools/check_staging_site.py`): the three wordings, the areas and their files, the links (desktop and phone words), and a commit before any app change in its pull request.
- `README.md` (Staging): the note.

---

## 2026-12-02 · #249

### Changed
- **Staging Edit panel: text, notes and styles** (`tools/staging_edit.js`, `tools/make_staging_site.py`; #246), as designed on the staging design canvas (Edit side panel): the Edit panel button opens a 380 px panel on the right that pushes the page aside (on a phone, a bottom sheet with **Text | Style | Note** tabs). While it's open, a click (tap) picks any element and the app's links and buttons don't act; Esc or the button closes it.
  - **Applies to:** **All like this** (default: every element with the same classes, with how many are on the page, the others outlined) or **This one only** (an exception, marked so). A change to all is one style rule, so it follows the page as it renders; an exception follows its element too.
  - **Text:** the wording, matched to its English or Spanish entry, with **Put back**; numbers from the bills can't be changed, and a block that holds other things says to pick its text.
  - **Style:** text colour, background and border colour from the app's own colours (point at one for its # code), then any colour from a picker or a # code, marked **New colour**; the app's two fonts, size, weight, border width and corners; a warning when text gets hard to read; a note when the elements of a kind don't all look alike for a property ("These 3 don't all use the same text colour now (2 different)."), kept after the change and in the copy; a dot on each changed property; **Reset this element**.
  - **Note** on anything; a chart shows a placeholder for its settings (#210).
  - **Footer:** the number of changes, **Undo**, **Reset** (everything) and **Copy**, which shows the comment and copies it: Text, Text with no entry, Style (element, property, before, after, applies to) and Notes.
  - Replaces editing text in place, Alt-click notes and the bar's second row (**Copy changes**, **Clear**). Changes kept in the tab by the earlier Edit mode carry over.

### Technical
- **Checks** (`tools/check_staging_site.py`): the panel on desktop (its place and push, the empty state, the footer greyed out with no changes; a text matched to its entry, Put back, values and bold, a number from the bills, text with no entry, a chart; All like this on every element of a kind, with Before and After, and the note when they didn't all look alike (before, after and in the copy); This one only on one element, kept when the page renders again; a # code, a wrong one, New colour; the readability warning; a note; Undo; links that don't act; a Spanish edit; the copied comment; a reload; Reset and Undo after it; Esc, not while typing) and on a phone at 390 and 360 px (a bottom sheet, Text | Style | Note tabs).
- **Docs:** `README.md` (Staging), `CLAUDE.md` §2, §3 and §8.

---

## [0.18.1] — 2026-12-01

### Latest changes
- **Only versions you can see a change in** (#253): a version whose only line is "Maintenance and minor fixes. Nothing changes for you." is no longer listed, so the numbers can jump (v0.15.0 → v0.16.0), and a day left with none has no heading. The title's count, each day's count and the New / Improved / Fixes cards count only what's listed, and the page still shows the newest 15 (plus the rest of the 15th's day), so it reaches further back.
- **The version in use always shows** (#253): when it's a behind-the-scenes version, it's listed with **Live** and the general line, so Live, the **Last update** card and the footer always show the same version. Once a newer version is in use, it drops out like the others.

### Technical
- **One rule** (`js/latest-changes.js`): `LatestChanges.listed()` decides what the page lists (a version with a date and something visible, or the version in use); `shown()`, `days()` and `stats()` all go through it, and **Last update** is now the version in use when it's listed (the newest version listed otherwise, as on a branch). The footer's dot is unchanged (#196).
- **Browser checks** (`tools/check_app.py`): the recounts follow the new rule; a new check on made-up entries (a behind-the-scenes version in use, a visible one in use, an older one in use, which Last update follows too) and on the page with the newest behind-the-scenes version in use, in both languages: Live, Last update and the footer show it, it's the only behind-the-scenes row, no empty days, and every count matches the rows.
- **Latest changes** (`js/latest-changes.js`): this release's entry.

### Docs
- **`docs/DESIGN.md` §5.5** and **`CONTRIBUTING.md` §7**: the rule.

---

## [0.18.0] — 2026-12-01

### Home (welcome card)
- **A close-up of the example bill under the welcome card** (`js/views-bill-preview.js`, `js/ui.js`, `js/i18n/bill-preview.js`, `index.html`): with nothing loaded, the welcome card spans the page and a second card sits under it: "Your privacy", **What we use from a bill**, one sentence (your name is never saved, your account number becomes a code), then the top of page 1 of the example bill marked the way privacy page 1 marks it (the name as a black box, the account number as a grey code with a lock, the period, total owed and usage in green), without the badge numbers, which belong to the full page. Beside it (under it on phones), a key in the order the marks appear on the bill: **Never read** (your name), **Turned into a code** (your account number, so the same bill isn't added twice) and **Saved in this browser** (billing period, total and kWh used). Pointing at a row, or reaching it with the keyboard, keeps only its marks lit and fades the rest; on phones a tap turns a row on and a second tap off, with a line under the key saying which ("Point at one…" / "Tap one…"). **See the whole example bill →** is a plain link under the key that opens privacy page 1 (What do we read from a bill?), and ← Back returns to the welcome card. The drawing comes from the same functions as page 1 (`whoBlock`, `periodBlock`, `totalBox`, `usageBox`), so the two can't drift apart. The text link under the welcome card's buttons is gone (the footer link stays). Design: canvas "EnergíaPR: Bill close-up under the welcome card (#107)", option A (2026-11-26). Closes #106.

### Technical
- **App checks** (`tools/check_app.py`, `check_welcome_peek`): the close-up sits under the welcome card at its width, its marks match the field map with no badges, the key follows the order the marks appear, pointing (desktop), keyboard focus and taps (phone: on, move, off) light only that row's marks, the right hint shows, the link opens page 1 and Back returns, and the Spanish text is there.

### Docs
- **Latest changes** (`js/latest-changes.js`): this release's entry (the close-up and its key).

---

## [0.17.0] — 2026-12-01

### Settings
- **In this browser right now** (#99; `SettingsView.savedNow` in `js/views-settings.js`, `set.saved.*` in `js/i18n/settings.js`, `index.html`): a card in **Your data**, above the buttons, lists what is saved for this visitor as counts and names, never a figure, date or code value. **Bill data**: "From 24 bills" with "Numbers only, PDF files discarded." (ES "De 24 facturas", "Solo los números, los archivos PDF se descartan."), or "From 24 example bills", "Invented, not yours". **Account code**: how many account keys are stored (1 with your own bills, 0 with example bills). **A random code** (the salt; ES "Un código al azar"): 1 once your own bills were added, else 0. **Settings**: Language and/or Explain when you chose them. Each reads **None** (ES "Ninguno") when nothing is saved. It is read from what is stored, so it changes right after adding bills or erasing. It ends with **See where it's kept →** (privacy page 3), which replaces the "See where they're kept →" link that sat in the status line. Design agreed by @gitluis on 2026-11-19 ("Bill Preview side column ideas" canvas, page "3 v2").
- **Privacy page 1** (`js/views-bill-preview.js`, `bp.seeSaved`): the blue note ends with **See what's saved →** (ES **Mira qué se guarda →**), which opens Settings at Your data.
- **Word guide** (`UI.DEF_IDS`, `def.randomCode.*` in `js/i18n/core.js`): a new entry, **Random code** / **Código al azar**, says what the random code is for and that it never leaves the browser.

### Docs
- `docs/DESIGN.md` §5.4 (Settings → Your data).

### Technical
- **Checks** (`tools/check_app.py`): `check_saved_now`: nothing saved, example bills and three of your own bills (in Spanish, with both settings chosen), no figure, date or code value in the card, no sideways scroll, page 1's link opening Settings at Your data, None again after the erase, and the Word guide entry; desktop and phone.
- **Latest changes** (`js/latest-changes.js`): this PR's entry (the card, page 1's link and the Word guide entry).

---

## 2026-12-01 · #245

### Technical
- **Staging bar: a blue line instead of the work-zone stripe** (`tools/make_staging_site.py`; #243): the bar ends in a plain 4 px blue line, so it stays apart from the app without drawing the eye (bar O on the staging design canvas).
- **Staging Edit button: icon only, opens and closes the edit panel** (`tools/make_staging_site.py`, `tools/staging_edit.js`; #244): the pencil and the word Edit become one square icon, a panel's edge with an arrow, white with a grey border in both states. The arrow is blue in both states: off, it points out of the edge (open); on, back toward it (close). The tooltip and the label follow the state (**Open edit panel** / **Close edit panel**; on Live, greyed out with **Edit panel isn’t available on Live**). On a phone it has a row of its own under Commit, full width, with the words beside the icon instead of a tooltip (on Live, **Open edit panel** greyed out), the edge at the bottom and the arrow pointing up, then down. It turns light grey on hover, and Esc turns Edit off once no text is being edited and nothing else is open (a note, the copy box, or the app's own Word guide, menu or tooltip, which Esc closes first). It still switches today's Edit mode until the edit panel is built.
- **Checks** (`tools/check_staging_site.py`): the bar's 4 px blue line, desktop and phone; the Edit button is one square blue icon with no words on desktop, white with a grey border, its arrow, label and tooltip following the state; on a phone, its own full-width row under Commit with the phone icon and its words, the tooltip inside the window, the hover, Live's greyed icon and tooltip, and Esc (undoes a text edit, closes a note being typed or the Word guide, or hides a header button's name, first, then turns Edit off).
- **Docs**: `README.md` (Staging).

---

## 2026-11-27 · #255

### Docs
- **`/review-qa`'s chat report in a new order** (`.claude/skills/review-qa/SKILL.md`, step 7; #254): Fixed in this PR, Proposed new issues, Knock-on, QA, Checklist, then Outcome last. Its **Lines to delete by hand** item is gone.
- **Leftover attribution lines aren't reported** (`CLAUDE.md` §0, the skill's rule above step 0; #254): Claude still reads each comment or description back and tries once to remove a line the GitHub connection added after the session link; if it stays, Claude leaves it without listing it.

---

## [0.16.1] — 2026-11-27

### Home, Consumption
- **Phone charts open at the newest bill** (#101): on narrow screens, Home's **Last 24 bills** now opens scrolled to the newest bill, as Consumption's chart already did; scrolling left reaches the older ones. Before, it opened at the oldest bill with the newest off-screen to the right.
- **A redraw keeps the scroll** (`js/ui.js`): when a page redraws itself (the Explain button, the language), each sideways chart stays where it was scrolled, even when two redraws come one right after the other. The position is kept as how far across the chart was scrolled, so it still points at the same bills when the chart's width changes. Opening the page again starts at the newest bill.

### Technical
- **One place for it** (`js/ui.js`): `UI.chart` scrolls any chart inside a `.chart-scroll` box to the newest bill, and `UI.renderView` remembers each chart's position while the same page redraws. Consumption's own copy of the scroll (from #60) is removed (`js/views-consumption.js`). Any page added later that draws its chart this way, such as Costs, gets it too.
- **Browser checks** (`tools/check_app.py`): a new phone-width pass for Home and Consumption, in both languages and both levels: each chart opens at the newest bill; Explain and language redraws, and two redraws in a row, keep a chart scrolled to the oldest bill; leaving and coming back starts at the newest again. Costs is checked the same way, plus a tap on its oldest bar, once that page exists.
- **Latest changes** (`js/latest-changes.js`): this release's entry: Home's chart opens at the newest bill, and charts keep their scroll when Explain or the language changes.

### Docs
- **`docs/VISUAL-DESIGN.md` §7**: charts of bills open at the newest bill on narrow screens and keep their scroll while the page redraws.

---

## 2026-11-27 · #251

### Changed
- **Staging shows a pull request with its own staging tools** (`tools/staging_prs.py`, `tools/staging_own_tools.sh`, new; `.github/workflows/deploy-staging.yml`, `tools/make_staging_site.py`; #250): a pull request that changes `tools/make_staging_site.py` or `tools/staging_edit.js` now has its folders on dev.mienergiapr.com built with its own copy, so a change to the bar or the Edit panel can be tried there before it merges. The whole site is still built with master's tools first; then each such pull request's `pr-<N>` folder is built again with its own `make_staging_site.py` (run without the GitHub token) and put in its place. Every other folder, the start page and Live keep master's.
  - **Only while it's current:** if master has changed the staging tools since the branch last took master in, its copy is out of date and master's is used, and the deploy log says so.
  - **Never stops a deploy:** if its own tools fail to build, its folder keeps master's and the log shows why.
  - **Edit with no app change:** such a pull request gets the Edit button even when it changes no app files (it's what it changes), tried on the app it shows.

### Technical
- **Checks** (`tools/check_staging_site.py`): a pull request with no app change that changes the staging tools has Edit; `staging_own_tools.sh` puts its own build in its folder and leaves the others alone; tools that fail leave master's folder as it was and don't stop the deploy.
- **Docs:** `README.md` (Staging), `CLAUDE.md` §2, §3 and §8.

---

## [0.16.0] — 2026-11-27

### Privacy pages (new, Settings → Privacy)
- **Three pages** that show, on an example bill, what the app reads, how and where it uses each number, and where everything is kept, as agreed in the "Privacy pages final" canvas (2026-11-17). Each opens with ← Back, "Privacy · n of 3" and its title, and ends with links to the previous and next page. Both languages; the bill's printed labels stay in Spanish. Closes #68.
- **1 · What do we read from a bill?** (`js/views-bill-preview.js`, `js/i18n/bill-preview.js`, `js/billmap-luma.js`; `#/bill-preview`): a redrawn example LUMA bill (all four pages, synthetic figures from `samples/bills/2026-10.json`, no utility logo, an "EXAMPLE · EJEMPLO" watermark) with every field marked: saved on this device (green outline), turned into a code (grey box with a lock), never read (black box, nothing underneath) or not read (dimmed). The whole page shows with no scroll bar; Fit fills the width; edge to edge on phones. Thumbnails and zoom (buttons, pinch, double-tap, Ctrl + wheel, keys; drag to pan) in the side column, above the drawing on phones. A panel sized to its content follows the mark being pointed at (hover, tap or keyboard focus; a bottom sheet on phones): the pages the field is on, its number and name, a status pill, one or two sentences, a link to page 2 for the codes, and ‹ › through all 16 fields. Then the page's counts and the fields not printed on the bill. Page 1 the first time; the same tab returns to where the reader left off, kept in memory only.
- **2 · How and where do we use the data from a bill?** (`js/views-privacy-use.js`, `js/i18n/privacy-use.js`; `#/privacy-use`): each number joined by lines to the pages that use it (pointing at one draws its lines on top; pages not released yet are faded, their lines dashed), a grid of numbers × pages on phones, and a note saying what the number is for. Then the three codes (Account, Bill and Information code: made from → scrambled → saved, with the real result for an invented number) and *Your data is…*.
- **3 · Where is the data stored?** (`js/views-privacy-stored.js`, `js/i18n/privacy-stored.js`; `#/privacy-stored`): a diagram of the eight pieces between GitHub Pages and the database, redrawn top to bottom on phones; pointing at a piece fills a panel (a bottom sheet with ‹ › and Close on phones), and moving off clears the highlight but keeps the panel. Then where data goes when you add a bill, look, change a setting, close or clear ("Nothing reaches the internet ①."), how to check it in the browser's developer tools, and how to erase it.
- **Settings** (`js/views-settings.js`, `js/i18n/settings.js`, `index.html`): Privacy reads "Your bill information never leaves your browser…" and lists the three pages as numbered links joined by a line; Your data adds "See where they're kept →". New colour token `--bad-ink` and icons `tab-costs`, `tab-fuel`, `lock` (`js/ui.js`).
- **More ways in** (`js/ui.js`, `js/views-import.js`, `js/init.js`, `js/i18n/core.js`): a "What we use from a bill" link on the welcome card (under its buttons), and on the right of the footer on every page (in place of "Your bills never leave this browser."); from the PDF review page, the bills being reviewed are still there on the way back. Each privacy page's **← Back** returns to the page the reader came from before entering the three pages (`PrivacyNav.back`, from the `hashchange` event's old URL; moving between them with Next or the previous link keeps it), or to Settings when opened directly. Hover on the pages' marks, numbers and pieces waits for the pointer to move (`PrivacyNav.settle`), so page 1 opens on the account number even when the pointer rests where the link was.
- **Welcome card** (`js/ui.js`, `js/i18n/core.js`, `index.html`): reads "Load your bill(s) to start. Everything stays in this browser.", then **Try with example bills** and **Add bills (.pdf)** (now the blue, primary button: adding your own bills is the main action), then the link; the line repeating that nothing is uploaded is gone (the link covers it), and the card now spans the page width like the other cards.
- **Always Detailed** (`js/ui.js`): a view can register `detailLocked: true`; the header's Explain button then shows on, lit and locked ("Always on for this page", `shell.explainLocked`) without changing the saved setting (`UI.levelLocked`, `UI.level`). The three privacy pages are the first such pages.
- **The printed history is read** (#134, after #135): field 14 is **Saved** (`js/billmap-luma.js`), its panel says it's read as printed and fills a year on Home and Consumption, page 2 lists it for those two pages, and page 1's drawing of page 4 shows a row of month labels under each chart and costs as `$0.27`, as on the real page.

### Technical
- **Field map check** (`tools/check_bill_hash.js`): the map in `js/billmap-luma.js` must name every field `Fingerprint.intake` keeps (`ACCOUNT_KEEP`, `METER_KEEP`) as saved and every field it drops (`TOP_DROP`, `SOURCE_DROP`, the meter number) as never read, its example bill must equal the sample, and the codes it shows must be what `js/bill-hash.js` computes.
- **App checks** (`tools/check_app.py`): `check_bill_preview` (the Settings list and links, footer, welcome-card and review-page links, Back to Settings / to the review page (bill still there) / to Settings when opened directly, the locked switch (setting untouched), the off-bill list, a mark on every page the map names and no other, badge numbers, legend counts, empty black boxes, the watermark, no account number in the drawing, no scroll bar at Fit, hover / focus / stepping and zoom on desktop, the bottom sheet on phones, both languages); `check_privacy_use` (lines lit on top, the phone grid, the codes shown are what `js/bill-hash.js` gives); `check_privacy_stored` (eight pieces, panel and highlight, the phone sheet closed until a tap, both languages); `check_privacy_nav` (a mouse click from Settings opens page 1 on the account number, and Back after Next and the previous link goes to Settings). All three pages are in the every-page loop (both languages, both levels, both widths).

### Docs
- `docs/DESIGN.md` §5.4 and §5.6, `docs/VISUAL-DESIGN.md` §5.1 and §8.4, `docs/BILL-FORMATS.md` (the LUMA field map), `docs/OPEN-QUESTIONS.md` Q25, `CLAUDE.md` §3, §4 (map kept in step with intake; a locked view; never "encrypted") and §6.
- **Latest changes** (`js/latest-changes.js`): this release's entry (the privacy pages and the footer link).

## [0.15.2] — 2026-11-26

### Latest changes
- **One plain line for behind-the-scenes versions** (`js/i18n/changes.js` `lc.quiet`, `js/views-changes.js` `lines()`, `js/latest-changes.js`; #247): every version with nothing visible now reads "Maintenance and minor fixes. Nothing changes for you." / "Mantenimiento y arreglos menores. No cambia nada para ti.", the familiar wording most sites use, instead of its own "Behind-the-scenes work: …" note on developer work a person has no reason to read. The nine entries' `quiet` notes are gone, and an entry with nothing visible is just `lines: []`. The scorecards and the footer's dot are unchanged.
- **Rules and checks**: `CONTRIBUTING.md` §7, `docs/DESIGN.md` §5.5, the pull request template and `/draft-pr` no longer ask for a note. `tools/check_app.py` expects the new line on every behind-the-scenes version, in both languages, and fails if an entry adds its own `quiet` note again. Closes #247.

## [0.15.1] — 2026-11-26

### Technical
- **No commit in a local checkout's footer** (`js/core.js` `appLabel()`, `js/init.js`, `js/ui.js`; #239): a local checkout of a pull request's branch reads **Local · PR #N** again, in both languages. `readLocalCommit()` and `appLocalCommit()` are gone, so the app no longer reads the checkout's `.git` folder, and the only fetch at runtime is the app's own files (`CLAUDE.md` §4 loses its exception). Staging and production are unchanged. `tools/check_app.py` expects the shorter label and checks that no code reads `.git`; `CLAUDE.md` §2 and §4, `CONTRIBUTING.md` §4 and `docs/VISUAL-DESIGN.md` (Footer) follow. Closes #239.

## [0.15.0] — 2026-11-24

### Home
- **Edit a saved bill** (`js/views-edit.js`, `js/i18n/edit.js`, new; `js/views-home.js`; edit CSS slot in `index.html`): with your own bills loaded, each month in **Show all bills** has a small **Edit** button, which reads **Edited** once the bill has edits. It opens the editor (`#/edit?bill=<id>`): the review page's card with the period dates locked ("To fix a date, delete this bill and add it again."), what the bill says under each changed field, an **Edited** chip, "You changed N figures." with **Reset to original** (asks: **Reset** / **Keep my changes**), and **Save changes** / **Cancel** pinned at the bottom. A total that doesn't add up can be saved and keeps its warning. With Explain on, the table and the chart say when they use edited figures. Example bills can't be edited. Closes #79.
- **A month a later bill corrected** (`Calc.correctedBy`, `Calc.liveEdits`; `ImportView.card`): its kWh and charges come from that correction, so the editor locks them (greyed out with a lock, no lines added or removed) and says why: "Your March 2026 bill corrected this month, so its kWh and charges come from that correction." Days, dates, reading type and balances can still be edited. Edits stored for the locked fields never show and don't mark the row **Edited**.
- **Delete this bill moves into the editor**: the trash can added to the table by the previous entry is gone, so Edit and Delete can't be mis-tapped for each other. **Delete this bill** sits at the bottom of the editor, with the same question and rules.

### Importing bills
- **Edits and re-added PDFs** (`UI.addBills` in `js/ui.js`): a PDF added again is compared with the bill as read, so the same one is skipped and the edits stay. A reissued bill that would replace an edited one says "Your changes to this bill will be lost." in its question; **Replace** brings it in clean.

### Technical
- **Edits stored apart** (`js/calc.js`, `js/db.js`, `js/init.js`, `js/ui.js`): `Calc.diffEdits` keeps only the fields that differ from the bill as read, `UI.saveEdits` stores them by bill id in `State.billOverrides` (IndexedDB `meta` record `overrides`, mirrored to `localStorage` key `utility-bills.overrides`), queued with the imports. Every page reads `Calc.editedBills(State.bills, State.billOverrides)`, which applies them to a copy, recomputes the subtotals and the adds-up warnings, and marks the row `edited`. Bills, fingerprints and their own warnings are never changed. Saving the bill list drops the edits of bills that are gone; Erase data removes the record with everything else. Bills saved before keep working with no edits: nothing to migrate.
- **The review card serves both pages** (`js/views-import.js`): `ImportView.card(d, i, { edit })`, `ImportView.wire(root, list)` and `ImportView.finish(d)`.
- **Routing** (`UI.route`, `UI.param`): an address may carry a value after the page (`#/edit?bill=…`).
- **Icons**: `lock`, `pencil`, `undo`.
- **Rider codes** (`ParserLuma.lineCode` in `js/parser-luma.js`): the parser's rule in one place (only a "Cláusula …" line takes a code from its label). The review card's save (`ImportView.finish`) keeps each line's code, set by the parser or when its label is typed, so a line nobody changed never reads as an edit. A malformed address after `?` gives no value instead of an error (`UI.param`).
- **Latest changes** (`js/latest-changes.js`): this PR's entry (Edit, and Delete moved into the editor).
- **Docs**: `docs/DESIGN.md` §4 (the user's edits) and §5.1, `docs/VISUAL-DESIGN.md` §8.1, `CLAUDE.md` §3, §4 and §6.
- **Checks**: `tools/check_parser.js` (`lineCode`); `tools/check_calc.js` (a corrected month ignores edits to kWh and charges; only changed fields kept, the bill as read untouched, subtotals and adds-up worked out again, the row marked); `tools/check_app.py` `check_edit`, desktop and phone (example bills, Edit → editor, locked dates, "On the bill", Cancel, Save, storage apart and mirrored, reload, Reset asks, Keep my changes, a total that doesn't add up, same and reissued PDF, both languages and levels, no sideways scroll, delete drops the edits, a corrected month's locked fields and note). `check_delete` now deletes from the editor and checks the table has no trash can.

---

## 2026-11-24 · #233

### Fixed
- **Staging builds again on branches from before the icon files** (`tools/collect_app_files.sh`; #232): since #228, the script copied `favicon.ico` and `icons/` unconditionally, and staging builds every open pull request with master's copy of it, so the first branch without them stopped every staging deploy. It now copies them when they're there; `--release` still refuses a copy without them.
- **The staging start page and the redirect pages show the logo in the tab** (`tools/make_staging_site.py`; #232): master's `favicon.ico` and `icons/` are copied to the site root and linked from them. A copy from a branch without the icon files also gets the site root's `favicon.ico`, which browsers ask for when a page links none.

### Technical
- **Checks** (`tools/check_staging_site.py`): one commit is built from a checkout without the icon files (as a branch from before #227); its copy has none and the site still builds; the site root holds master's icon files and the start page and a redirect page link them in order, each loading; a release from such a checkout is refused.

---

## [0.14.0] — 2026-11-24

### Home
- **Delete one bill** (`js/views-home.js`, `js/i18n/home.js`, Home CSS slot in `index.html`): with your own bills loaded, every row of **Show all bills** has a small trash can right after the bill's month (lined up down the column, and visible on a phone without scrolling the table), in Simple and Detailed. It asks first ("Delete your March 2026 bill? This can't be undone." — **Cancel**, then **Delete** in red, with no blue button, so nothing invites the delete; Esc counts as Cancel) and then recomputes every number and chart; a hole left behind shows up in the existing "gap in your bills" flag. The question names what else changes when corrections are involved: deleting a bill that corrects an earlier month sends that month back to its original figures, and deleting a month a later bill corrected keeps the corrected figures. Deleting the bill that holds a correction, once the corrected month's own bill is already gone, says that month goes too. A month shown only from a later bill's correction has no trash can. Example bills have none either; they are still replaced as a set.
- **Last bill**: deleting it returns to the first screen and resets the account-key salt (nothing pseudonymous stays behind, and another account can be added); language and detail level stay.

### Technical
- `UI.removeBill(id, opts)` in `js/ui.js`: asks with the existing dialog, then saves the remaining bills through `UI.setBills`. It does nothing while Erase data waits for another tab, and nothing if everything was cleared while the question was open. `UI.ask` takes `danger: true` for this: the safe answer first as a plain button, the action second in a new red `.btn.destructive` (`--danger-ink`); every other question is unchanged. No new place stores data, so Erase data is unchanged. The button uses the existing `trash` icon (the one on Latest changes' **Removed** tag). The question is worked out when it shows, from the bills then, so a delete queued behind an import names the corrections as they are after it.
- **Deletes wait for imports** (`UI.removeBill`): a delete is queued with the imports (v0.7.8), so it waits for an import's open question and starts from the bills that import saved. Without this, an import waiting on its question saved its list over the delete and brought the bill back.
- `tools/check_app.py`: deletes a middle bill, checks the table, totals and storage, reloads, checks example bills show no trash can, and deletes down to the last bill. A delete started while an import's question is open waits for it, and both are kept (fails without the queue).

### Docs
- `docs/DESIGN.md` §5.1 and `docs/VISUAL-DESIGN.md` §8.1: the trash-can column and its rules.
- **Latest changes** (`js/latest-changes.js`): this release's entry.

---

## [0.13.5] — 2026-11-24

### Shell
- **The logo in the browser tab, bookmarks and phones' home screens** (`icons/icon.svg`, `favicon.ico`, `icons/apple-touch-icon.png`, three `<link>` tags in `index.html`; #227): the site had no icon, so browsers showed a blank one. The tab icon is the header's plain logo mark (never the Christmas one); the SVG swaps face and needle on a dark browser (white face, ink needle, the same sun arc) so it stays visible on dark tabs, and a thin ring in the face's opposite colour goes round it, so the circle also reads on a dark private window while the browser's theme is light (the icon follows the theme, not the window). `favicon.ico` (16, 32, 48 px) is for browsers that don't take an SVG and for anything that asks for `/favicon.ico`; the 180 px home-screen icon is the mark on a white tile. Relative paths, so `file://` and staging work too.

### Technical
- **Deploys and tags** (`tools/collect_app_files.sh`, `APP_FILES` in `.github/workflows/deploy-staging.yml`, `APP_FILES` and `APP_FOLDERS` in `tools/tag_versions.py`): `favicon.ico` and `icons/` are app files, published with the app.
- **Checks** (`tools/check_app.py`): the page links the SVG, the .ico and the home-screen icon in that order and each loads; the .ico holds 16, 32 and 48 px; the PNG is 180 px square; the SVG draws an ink face, white needle and white ring in a light browser and the reverse in a dark one, drawn on a grey page so the ring shows; the new files' names pass the ad-block name check.

### Docs
- `CONTRIBUTING.md` §7 (App files, and the lists to keep in step), `README.md` (Hosting), `CLAUDE.md` §3 (tree) and §5 (the icon files are the one place colours are written out), `docs/VISUAL-DESIGN.md` (Logo: tab and home-screen icon).

---

## 2026-11-24 · #231

### Workflow
- **The `idea` label is listed** (`CONTRIBUTING.md` §2, Labels; #230): `idea` joins the extras, for an idea on the roadmap that isn't planned yet. GitHub created the label when #229 was filed.

---

## 2026-11-24 · #212

### Workflow
- **`/review-qa` checks the PR's staging copy** (`.claude/skills/review-qa/SKILL.md`, step 4, **Staging copy**; #211): for a PR that changes the app, it opens `dev.mienergiapr.com/pr-<N>/<commit>/` for the PR's latest commit with the Cloudflare Access token the session's environment sends, and checks that it loads with no console errors from dev.mienergiapr.com itself (errors from other hosts are listed, not counted) and that the footer reads "Staging · PR #N · <commit>" for this PR and commit. One row of the QA table: pass, fail, or skipped with the reason (no app change, staging off, no token in the session, a deploy failure outside the PR).

---

## [0.13.4] — 2026-11-24

### Changed
- **Shorter footer on test copies** (`js/i18n/core.js`, `js/core.js` `appLabel()`; #225): **Staging · PR #N · abc1234** on staging, **Staging · Live · abc1234** on Live, and **Local · PR #N · abc1234** in a local checkout, whose commit is read once at boot from its own `.git` (`readLocalCommit()`, the only request for a file outside the app, and only on a local checkout of a branch; **Local · PR #N** when it can't be read, as on `file://`). Production still shows **EnergíaPR vX.Y.Z**.
- **Staging bar: a PR box you can type in, and a Commit list of the last 5** (`tools/make_staging_site.py`, `tools/staging_prs.py`, `.github/workflows/deploy-staging.yml`; #225), as designed on the staging design canvas (V5):
  - **No Staging badge:** the work-zone stripe marks staging.
  - **PR box:** lists every open pull request, lowest number first, with a Ready (green), Draft (grey) or No app change (greyed, dashed) pill and the one you're on ticked. A number matches the start of PR numbers, a word matches titles (capitals and accents ignored); ↑ ↓, Enter and Esc work. On a phone the closed box shows the number only. Start page cards use the same pills.
  - **Every open pull request is listed,** including those with no app change: their commits show `master` as Live has it, with a note saying so, and no Edit.
  - **Commit list** replaces Previous | Current: the pull request's last 5 commits, newest first, greyed when they change no app files ("Set PR number" commits included). A greyed commit holds the app it shares with the newest older commit that changes it, a blue note says so, and its footer names it, so `/review-qa` finds the pull request's latest commit (#211). The latest commit is marked Latest, plus "behind · N" or "conflicts" when it isn't up to date with `master`. A pull request still opens at its newest commit that changes the app.
  - **Live** is the last row of the Commit list, under a line: master's commit, "master" and a green Live pill. Picked, the Commit picker shows them and the PR box shows its placeholder; Edit is greyed out on Live. The list's top line reads "Last 5 commits + live (master)", and there's no line at its bottom.
  - **Edit:** a simpler, thinner pencil, amber while Edit is on.
  - A picked PR and a picked commit get a blue border; every switch keeps the page you're on.
- **Deploys:** every push to a pull request now rebuilds staging (each one adds a commit to its list), not only pushes that change app files. Each commit that changes the app is built once, and a commit with no app change gets a copy of the build it shares.

### Technical
- **`tools/staging_prs.py`** (new) lists the pull requests, their last 5 commits, which change the app, the app the others share, behind (GitHub's compare) and conflicts (GitHub's mergeable flag). `make_staging_site.py` takes `--builds` (one folder per commit that changes the app).
- **Bridge:** until this merges, this pull request's own staging runs take the tools from its branch, since `master` doesn't have `tools/staging_prs.py` yet.
- **Checks** (`tools/check_staging_site.py`): the start page's cards and pills; the PR box (every PR on focus, a number, a title word, no match, Esc, Enter keeping the page); the Commit list (greyed rows, Latest and behind or conflicts on the latest only, the commit shown ticked, the page kept); a pull request opening at its newest commit that changes the app; a commit and a pull request with no app change (footer, note, no Edit on the latter); Live (picked from the Commit list, master in the picker, the PR box empty, Edit greyed out, its footer); the bar's order on desktop and its two rows at 390 and 360 px.

### Docs
- `README.md` (Hosting, Staging) and `CLAUDE.md` §2 and §3.

---

## 2026-11-23 · #217

### Fixed
- **Staging Edit mode: Clear puts the original text back** (`tools/staging_edit.js`; #215): Clear emptied the list and removed the highlights but left the edited wording on the page until a reload. Each edited text now keeps its markup from before its first edit, and Clear restores it.

### Technical
- **Checks** (`tools/check_staging_site.py`): after a reload, a text is edited and Clear must bring back its original wording.

---

## [0.13.3] — 2026-11-23

### Latest changes
- **The version on the right, a Live tag, tags of one width** (`js/views-changes.js` `release()` and `live()`, `index.html` changes slot, #214): each version's number is now a grey pill (`vX.Y.Z`) on the right, as tall as the tags and in their type, instead of a left column. On a computer it sits level with the first tag and every line wraps before it; on a phone it sits on the first tag's row and each line's text runs full width under its tag (a version with only a behind-the-scenes line gives it its own row; the "Preview of PR #N" card keeps its own layout there). The version in use shows a green dot and **Live** / **En vivo** before its pill, with no tooltip (screen readers hear "Current version (live)"); the dot's tap and Esc handling left `js/init.js`. Every tag is one width (112 px, the widest in either language), so the text after each starts in the same place.
- **Sparkles for New** (`js/ui.js` `sparkles`, from Tabler Icons, MIT, notice beside it): in the New tags and on the New scorecard, instead of the star, which read as "favourite".
- **Behind-the-scenes lines end "Nothing changes for you." / "No cambia nada para ti."** (`js/i18n/changes.js` `lc.quiet`, `js/latest-changes.js`), in the general line and every version's own, instead of "Nothing changes on screen." / "No cambia nada en pantalla."; `CONTRIBUTING.md` §7 now gives the new ending.
- **Checks** (`tools/check_app.py`): the pill reads `vX.Y.Z`; Live is on the version in use alone, reads Live / En vivo, has no tooltip and isn't focusable; pill, Live and tags share one height and text size; tags share one width with their labels fitting; desktop: the version on the right level with the first tag, lines wrapping before it, text starting in one place; phones at 390 and 360 px: the version on the first tag's row, text full width, a behind-the-scenes line under the version's row; every behind-the-scenes line's ending; the sparkles icon. Replace the dot's tooltip checks.

### Docs
- `docs/DESIGN.md` §5.5 and `docs/VISUAL-DESIGN.md` (Latest changes tag, day, scorecards; **Version pill** and **Live tag** replace **Current-version dot**).

---

## 2026-11-23 · #220

### Fixed
- **Staging deploys are no longer cancelled by runs that deploy nothing** (`.github/workflows/deploy-staging.yml`; #219): `concurrency` moved from the whole workflow to the deploy job. A new `changed` job decides whether the event changes the site (`DEPLOY_STAGING`, a title edit, a push that changes app files), and only when it does does the `staging` job run and take the `staging` slot, where a newer deploy still replaces an older one. Before, a description edit or a push with no app change cancelled a deploy in progress and then deployed nothing.

---

## [0.13.2] — 2026-11-23

### Footer
- **Staging's copy of the live app says so** (`js/core.js` `appLive()` and `appLabel()`, `js/i18n/core.js` `shell.live`, #183): a copy marked `data-live` with its commit (only the staging deploy writes it, for a pull request's **Live**) reads "Staging · Showing Live · commit abc1234" in the footer and Settings → About, in both languages, as staging labels do. Production, a local checkout and a pull request's own copies are unchanged. Latest changes: one behind-the-scenes line.

### Technical
- **Staging at dev.mienergiapr.com** (`.github/workflows/deploy-staging.yml`, `tools/make_staging_site.py`, #183): every open pull request that changes the app, its last 2 commits that changed the app (Current, the latest, and Previous) each in its own folder (`/pr-<N>/<commit>/`), and a copy of `master` as production has it (**Live**, `/pr-<N>/live/`, one per pull request so its bar knows where you came from), on a Cloudflare Pages project behind its own Cloudflare Access sign-in. The start page asks you to choose: a light grey bar across the top (a work-zone stripe along its bottom edge, a blue-outline **Staging** badge) with a **PR** dropdown, and a card per pull request. Choosing reloads the whole page at that pull request's current commit; **Live | Previous | Current** buttons switch it, oldest first, on the same page of the app (a pull request with one commit has Live | Current). The one shown is filled (green, amber, blue); each button's tooltip says what it is and names its commit. On a phone: the badge, the PR dropdown (numbers only, the title in its tooltip) and Edit on one row, the three buttons on the next, 44 px tall. The commit is written into each copy (`data-commit`, plus `data-pr` on a commit from before the PR number was set; on Live, `data-live`) for the footer. Bar and commit are added at deploy time, never committed. The whole site is rebuilt on each push that changes app files and when the list of pull requests changes; a merge closes its pull request, so Live follows `master` without a deploy of its own. Every response sends `X-Robots-Tag: noindex, nofollow`; runs only while the repository variable `DEPLOY_STAGING` is `true`; the action that uploads is pinned to a commit, like the others.
- **Edit mode on staging** (`tools/staging_edit.js`, inlined by `tools/make_staging_site.py`, #183): an **Edit** button at the right of each pull request's bar (black while on; not on Live). Click text to change it in place (Enter or **Keep** keeps it, Esc or **Undo** undoes it; both sit under the text with **Add a note**), Alt-click or press and hold to leave a note; links and buttons don't act while it's on. A second row in the bar counts the changes ("No changes yet" greys out **Copy changes** and **Clear**) next to three short steps. **Copy changes** gives one Markdown comment for the pull request: each text edit matched to its English or Spanish entry in `js/i18n/` (values such as `{month}` and `**bold**` come back as written in the entry; text with no entry is listed apart), and the notes, each with its page and language, ending with a check that no English edit was meant for the Spanish text or the other way round. Kept in the tab's sessionStorage until **Clear**, never in the app's saved data; staging only, so production never has it. Layout and chart settings follow in #210.
- **Checks** (`tools/check_staging_site.py`): builds a throwaway staging site from the checkout, with Live, and checks, in a headless browser, the start page, the bar (Live | Previous | Current, the page kept, a pull request with one commit, no Production link, one row on desktop, two on a phone at 390 and 360 px, the PR dropdown's numbers), Live (no Edit, its footer, no PR number), the footer label, Edit mode in English and Spanish (an entry, an entry with values and bold, text with no entry, Esc, Undo, a note, links not acting, the count, the comment and its closing check, a reload, Clear, nothing in localStorage) and that a production copy has none of it. `tools/check_app.py`: the footer and About with `data-live`.
- **Production gets production names** (#183): `.github/workflows/deploy-pages.yml` → `deploy-production.yml` (shown as **Deploy to Production**), its switch `DEPLOY_PAGES` → `DEPLOY_PRODUCTION`, its concurrency group `pages` → `production`, and its GitHub environment `github-pages` → `production`, protected to `master` by hand in Settings (GitHub only does that by itself for `github-pages`). What it publishes and when are unchanged.
- **One list of app files** (`tools/collect_app_files.sh`, #183): the copy steps and the guard against a draft version or a leftover pull request number moved out of the production workflow into a script both deploys use, so the two sites can never publish different files. Checked to copy the same files as before, and to refuse `X.Y.Z` and a `data-pr` number.

### Docs
- `README.md` (Hosting: production's new names, a **Staging** section and its one-time setup, including Claude's one service token for staging and, while it's gated, production), `CLAUDE.md` §2 and §3, `CONTRIBUTING.md` §7 (App files), `docs/DESIGN.md` (Hosting), `docs/VISUAL-DESIGN.md` (Footer), `docs/OPEN-QUESTIONS.md` (Q9).

---

## [0.13.1] — 2026-11-23

### Review page
- **The same PDF picked again is no longer listed twice** (`js/views-import.js`, `ImportView.add` and new `ImportView.repeatKey`, `js/i18n/import.js`; #166): a PDF whose bill is already on the review page (same period, account number as read and content fingerprint, worked out from the figures as read so a fix on the card still matches), or picked twice in one go, is dropped as it is added. Each bill keeps one card, so the title and **Add N bills** count it once, and a fix made on the card stays. A toast says so: "This bill is already on this page." / "Esta factura ya está en esta página." next to new bills, "You are already reviewing this bill." / "Ya estás revisando esta factura." when every PDF was a repeat. Nothing is saved: the key lives only in memory with the card.

### Docs
- `docs/DESIGN.md` §3.3 (repeats on the review page).

### Technical
- **Checks** (`tools/check_app.py`, desktop and phone): the same PDF again alone, twice in one pick, under another file name, after a fix on its card (the fix stays) and in Spanish gives one card, a title and button counting 1 and the toast; a new PDF next to a repeat gives two cards and "This bill is already on this page."

---

## [0.13.0] — 2026-11-22

### Latest changes
- **Scorecards above the title** (`js/views-changes.js`, `js/latest-changes.js`, `js/i18n/changes.js`, `index.html`; #202): four cards between **Back** and the title. **Last update** shows the newest released version, with "Today", "Yesterday" or "N days ago" under it (Spanish "Hoy", "Ayer", "Hace N días"), from its date against today in Puerto Rico (`LatestChanges.todayPR`), and no date (the list has it). **New**, **Improved** and **Fixes** ("Nuevo", "Mejorado", "Arreglos", with the tags' own icons) count the New, Improved and Fixed lines in the versions the list shows, so every number can be found by scrolling, with "in the last N days" under each ("en los últimos N días"; "in the last day" for one), N being the dates the list shows (`LatestChanges.stats`, over `LatestChanges.shown` and `days`); Removed lines, behind-the-scenes notes and a branch's preview don't count, and a zero shows 0. Desktop: one row of four; phones: one card with a row per scorecard, label on the left and value on the right, so the list comes up the screen. Counted from the app's own entries only: nothing is fetched. A new `clock` icon (`js/ui.js`); the other three use the New, Improved and Fixed tags' icons. Designed on the **EnergíaPR: Latest changes scorecards** canvas.
- **The version count sits beside the title** (`js/views-changes.js`, `index.html`; #202): "Showing the last N versions." under the title is gone; the title reads **Latest changes** with "N versions" / "N versiones" beside it in muted text, the same words and look as each day's count. `lc.note` and `lc.note.one` are removed.
- **Spacing** (`index.html`; #202): 34 px between the cards and the title (28 px on phones); the line over each day is 1.5 px (was 2 px), still darker than the 1 px lines between versions.
- **The version in use is a green dot** (`js/views-changes.js`, `js/init.js`, `index.html`; #202): the "Current version" pill becomes a small grey circle with a green dot right after the version number. "Current version (live)" / "Versión actual (en vivo)" shows in a tooltip on hover, tap or keyboard focus, and Esc hides it until it's left, the same as the header's data tag (`js/init.js` handles both); screen readers get it from sr-only text. `lc.current` is replaced by `lc.currentTip`.

### Docs
- `docs/DESIGN.md` §5.5 and `docs/VISUAL-DESIGN.md` (Latest changes scorecards, current-version dot).

### Technical
- `tools/check_app.py` (`check_scorecards`): the cards' order and wording in both languages at desktop and phone width; their counts against the entries; Last update on fixed clocks (today, yesterday, N days, and the Puerto Rico date near midnight UTC); a zero; the phone layout; and the current-version dot (on the version in use only, its tooltip by hover, tap, focus and Esc, its sr-only name).

---

## [0.12.6] — 2026-11-22

### Phones
- **Tiles are one card with a row each** (#208; `index.html`): under 520 px, a page's tiles (Consumption, Readings) lose their own borders and gaps and sit in one bordered card, a thin line between rows, the label on the left and the figure on the right at 20 px; a tile's extra line (Readings' "Send a reading before…", Consumption's Trend) runs full width under its row. With the example bills, everything below moves up about 220 px. Desktop and tablet unchanged.
- **Home's flags are one block, Total due is shorter, the bill card has two columns** (#208; Home's CSS slot and the shared flag CSS): the flags keep their tone and icon, one row each; Total due puts its amount and its line on one row under the date (the line drops under the amount when it doesn't fit); "kWh a day" and "¢ per kWh" sit side by side, each figure over its label. Home moves up 65–120 px. The import page's per-bill warnings are a flags block too, so they join the same way; a flag outside a block (Readings' "no cases" note, the import page's privacy note, the "didn't load" alert) keeps its rounded corners.
- **"kWh/day" next to a number with Explain off** (#208; `unit.kwhDayShort` in `js/i18n/core.js`, `js/views-consumption.js`, `js/views-home.js`): "kWh/día" in Spanish. With Explain on, the tiles keep "kWh a day"; chart titles, legends, tooltips and tables keep the full words either way. The Word guide's entry reads "kWh a day (kWh/day)" / "kWh al día (kWh/día)", so the short form can be looked up.

### Docs
- `docs/VISUAL-DESIGN.md` §6 (stat tile, flag, total-due card), §8.1 (hero) and §9 (phones, units).

### Technical
- `tools/check_app.py`: `check_phone_compact` at 390, 360 and 1280 px, both languages, Explain off and on, on Home, Consumption and Readings: tiles one card with each label and figure on one line, flags one block, Total due's amount under its date, the bill card in two columns, "kWh/day" only with Explain off, desktop tiles in a row and flags apart, no sideways scroll.

---

## [0.12.5] — 2026-11-22

### Latest changes
- **v0.9.0's Removed line names the Export button** (`js/latest-changes.js`; #198): it read "Saving your bills to a file and opening that file again." / "Guardar tus facturas en un archivo y volver a abrirlo.", which sounds as if the app kept people's bills somewhere. It never did: the app never keeps or uploads a bill PDF, and the numbers read from a bill stay only in that person's browser. The line meant the **Export (.json)** button in Settings (removed in #63 / #65), which downloaded those numbers to the person's own device. It now reads "The **Export** button in Settings. Add your bill(s) again as PDF." / "El botón **Exportar** en Configuración. Vuelve a añadir tu(s) factura(s) en PDF." v0.9.0's summary line is unchanged. The page doesn't show v0.9.0 today (it shows the newest 15 versions plus the rest of that day); this version's entry says the older words are clearer.
- **New icons for Fixed and Removed, every tag icon centred** (`js/ui.js`, `js/views-changes.js`; #198, decided by @gitluis on the Latest changes scorecards canvas): **Fixed** shows a wrench instead of a check, and **Removed** a trash can instead of a minus, on the page's tags. Both are new in-repo drawings in the app's stroke style. The star (New) sat about half a pixel high because its shape wasn't centred on its 24-unit box; it's moved down to the middle. All four shapes now centre on the box, so each sits in the middle of its tag. The unused `check` and `minus` icons are gone.

### Docs
- `docs/VISUAL-DESIGN.md`: the Latest changes tag's icons (wrench, trash can) and their centring.

---

## [0.12.4] — 2026-11-22

### Settings
- **Bill data, not bills** (`js/i18n/settings.js`, `js/i18n/core.js`, `js/latest-changes.js`; #206): five strings said the app keeps or stores "your bills", which reads as if the PDFs were stored; the app keeps only the numbers it reads from them. **Privacy** now says EnergíaPR "keeps only the numbers it reads from them, on this device, and discards the PDFs", and names the button as it reads ("Erase data" / "Borrar datos"); its two sentences on the name, address and account number and on the one-way code are dropped, since the privacy pages (#69) explain them. Erase data's waiting and failed messages say "your bill data" / "los datos de tus facturas"; the storage-blocked toast says "didn't let us save your bill data"; the other-account toast says EnergíaPR "works with" one account at a time. In Spanish, "data" is "datos".

### Docs
- `docs/DESIGN.md` §5.4: what Settings → Privacy says.

### Technical
- `tools/check_app.py` (`check_bills_kept_wording`): fails when a translation says the bills are saved, stored or kept, in English or Spanish; "bill data" and "datos de (tus) facturas" pass. The data tag's tooltip is allowed until #161 removes it.

---

## [0.12.3] — 2026-11-22

### Latest changes
- **The dot shows only for releases with something visible** (#196; `js/latest-changes.js`, `js/ui.js`): `UI.changesPending` also asks `LatestChanges.visibleSince(seen)`, which looks at every entry from the version in use (on a branch, its preview entry) down to, not including, the version last seen, and is true only when one of them has lines. A release with only behind-the-scenes work (`lines: []`) lights nothing; a visible one released before it, still unseen, does. No seen version, or one not in the list, counts every entry from the one in use down.
- **The tip card is removed** (#196; `js/ui.js`, `js/i18n/core.js`, `index.html`): `UI.tipCard`, `UI.wireTipCard`, its observer, the `.lc-tip*` CSS and the `shell.tip.*` strings are gone, and with them every entry's `summary` (it was only for the card) and `LatestChanges.announced()`. Opening the page still clears the dot; nothing else is saved, so Erase data is unchanged.

### Docs
- `docs/DESIGN.md` §5.5, `docs/VISUAL-DESIGN.md` §4 and §6, `CONTRIBUTING.md` §7, `CLAUDE.md` §3 and `/draft-pr` step 2: entries have no `summary`, the dot only for releases with visible lines, no tip card.

### Technical
- `tools/check_app.py`: no entry has a `summary`; no tip card anywhere; on made-up entries (a quiet version in use, a quiet one, a visible one, a quiet one), the dot is off when only quiet versions are unseen, on when the visible one is, on with a seen version not in the list, and off when every unseen version is quiet; on a branch the dot shows for a tester who saw `master`'s newest version only when the branch's entry has lines.

---

## [0.12.2] — 2026-11-22

### Footer and Settings
- **The PR label says where you are** (`appLabel()` in `js/core.js`, `shell.preview`, `shell.commit`, `shell.local` in `js/i18n/core.js`; #187): on a pull request's branch the footer and Settings → About said `Preview · PR #N`. On its staging preview (#183) they now read `Staging · Showing PR #N · commit abc1234`, the commit the preview was built from, so a tester can tell it shows the latest push; the commit comes from a `data-commit` attribute that only the staging deploy writes into the copy it uploads, never committed. Anywhere else, such as a local server, they read `Local Checkout · Showing PR #N`. The same in English and Spanish, as before. `master` still shows `EnergíaPR vX.Y.Z`, so production doesn't change.

### Docs
- `docs/VISUAL-DESIGN.md` (Footer), `CONTRIBUTING.md` §4 (Drafts).

### Technical
- **Checks** (`tools/check_app.py`): the footer and About checks expect both labels (staging with a commit, local without), and ignore a commit without a PR number or one that isn't a commit hash. The Latest changes check no longer expects a tip card for a release with nothing visible (no summary, only its behind-the-scenes note): the app shows the dot but has nothing for the card to say, and this is the first such release since the page was added.

---

## [0.12.1] — 2026-11-22

### Header
- **The Consumption tab is a plug** (`js/ui.js`, `js/latest-changes.js`; #200): its icon was a light bulb, the same picture as the **Explain** button, and the selected tab shows only its icon in the ink pill, so on Consumption two bulbs sat side by side. The `tab-consumption` icon is now a plug (two prongs, a body and a cord), in the desktop tabs and the phone menu; Explain keeps its bulb, off and on. Chosen on the design canvas "EnergíaPR: Consumption tab icon" (option A) over a wall outlet, a lightning bolt, rising bars and an electric meter.

### Docs
- `docs/VISUAL-DESIGN.md` §4: the tabs are a house, a plug and a dial; the light bulb belongs to Explain alone.

### Technical
- `tools/check_app.py`: the Consumption tab draws the plug, no tab draws a bulb, and the Explain button still does, on every page checked, desktop and phone, English and Spanish, both levels.

---

## 2026-11-21 · #195

### Workflow
- **`/review-qa` puts the version in the PR's title before merging** (`.claude/skills/review-qa/SKILL.md`, #194): #192 was merged with its version set in the files but not in its title, so its merge commit on `master` has no version. Step 5's version commit already followed `CONTRIBUTING.md` §4, but its own list named only the file changes. It now retitles the PR `vX.Y.Z: <short title>` and replaces **Suggested version** in the same step, and step 6 doesn't merge until the title, read back from GitHub, starts with that version (a PR with no app change keeps no version in its title).
- **Its comments end with the session link only, or the report says where they don't** (`CLAUDE.md` §0): #192's approval comment ended with a "Generated by Claude Code" line. The session's GitHub connection adds it on every save, and saving again adds it back, so it can't always be removed from a session. The skill now reads each comment and description back, tries once to remove such a line, and, when it stays, lists it in the report for @gitluis to delete by hand.
- **`CLAUDE.md` §0 says the same for everything Claude posts**: it said to replace such a line the next time a description is edited, which doesn't stick from a session. It now says to try once, then tell @gitluis where the line is.

---

## [0.12.0] — 2026-11-21

### Word guide
- **Search the Word guide** (#191; `js/ui.js`, `js/i18n/core.js`, `index.html`): the Word guide's × is now a plain icon too (it had a grey circle), with the same grey circle on hover as the magnifier (`.panel-icon`). A plain magnifier right of the title (grey circle and a "Search" tooltip on hover, blue while open, light blue hover then) opens a search field under the title with the cursor in it. The list filters as you type, on each term's name and sentence, ignoring capitals and accents (`UI.foldText`), with the matches marked (`UI.markText`) and a count line; no matches show a message and **Clear search**. The field's × clears the text; the magnifier again clears and hides the field; in the field Esc clears, then hides it, and the next Esc closes the Word guide. Closing the Word guide resets the search, which is never saved, so Erase data is unchanged. The panel's head and list are redrawn in place, and a click on a control the panel just redrew no longer counts as a click outside it (`js/init.js`). New strings in English and Spanish (`defs.search`, `defs.searchField`, `defs.clearSearch`, `defs.count`, `defs.none`, `defs.noneHint`).

### Docs
- `docs/VISUAL-DESIGN.md` §3 and `docs/DESIGN.md` §1: the Word guide's search.

### Technical
- `tools/check_app.py`: the magnifier and its label; the field opens under the title with the cursor in it and its placeholder; typing filters (two words per language, one in capitals, one without its accent in Spanish), every row shown matches, matches are marked and the count is right; the field's ×, no matches and Clear search (the Word guide stays open); Esc clears, then hides the field, then closes the Word guide; the magnifier hides the field and clears the search; reopening the Word guide starts with no search. Desktop and phone, English and Spanish, both levels.

---

## [0.11.5] — 2026-11-21

### Header
- **Christmas logo in December and January** (`index.html`, `js/core.js`, `js/ui.js`, `js/latest-changes.js`; #190): from December 1 to January 31, by the visitor's own date, the header's logo has a small decorated tree standing on its right, as tall as the mark; on February 1 it goes back to the plain mark by itself, so nothing has to be switched on or off by hand and it returns every year. The design is **Tree · Current** from the agreed canvas: the mark unchanged, with a tree (gold star, two garlands, red, gold and white ornaments, a white outline where it overlaps the circle). Both drawings sit in the logo link; `isHolidaySeason(date)` (December or January) sets `.brand.is-holiday` when the header renders, and CSS shows one or the other. The link, its name for assistive technology and the rest of the header are unchanged. The mark is about 40 px wide instead of 30 during the season; the phone header still fits on one line at 390 and 320 px with the example-bills tag's full label. Six colour tokens for the tree, used by the logo only (`docs/VISUAL-DESIGN.md` §4 and §5.1).

### Technical
- **Check** (`tools/check_app.py`, `check_holiday_logo`): with the browser's clock fixed in Puerto Rico's time zone, the regular logo shows at 23:59 on November 30 and from 00:01 on February 1, the tree logo at 00:01 on December 1 and at 23:59 on January 31, at desktop and phone width; the tree logo is 30 px tall and about 40 px wide; the logo link keeps its address and name in English and Spanish with both drawings hidden from assistive tech; in the season the phone header stays on one line at 390 and 320 px in both languages with the tag's full label and no sideways scroll; and `isHolidaySeason` is true for January and December only. Without the switch in `js/ui.js` it fails 16 ways.

---

## [0.11.4] — 2026-11-21

### Latest changes
- **What's new is now Latest changes** (#185), "Últimos cambios" in Spanish, in the footer, on the page and on the tip card ("See the latest changes" / "Ver los últimos cambios"). Everything behind it is renamed too: the address `#/changes` (view id `changes`), the files `js/latest-changes.js`, `js/views-changes.js` and `js/i18n/changes.js`, the globals `LatestChanges` and `ChangesView`, the `lc-` classes and `lc.` strings, the page's `index.html` slots, and the saved key `changesSeen`. The old address and the old saved key are not carried over: the site isn't announced yet, so nobody depends on them. Earlier versions' entries keep the name they had.
- **Versions grouped by the day they came out** (#185; `js/latest-changes.js`, `js/views-changes.js`, `js/i18n/changes.js`, `index.html`): one heading per day, newest first, with its date and how many versions came out that day; under it, that day's versions in the same format as before, without their own date line. The page shows the newest 15 versions plus the rest of the 15th's day (`LatestChanges.shown()`, grouped by `LatestChanges.days()`), and a plain grey line right under the title, replacing the opening line, gives the number shown ("Showing the last 18 versions."; singular for one; "only" dropped in both languages).
- **Dates follow Puerto Rico time**: thirteen versions' dates in `js/latest-changes.js` and here were corrected to the day they reached `master` in Puerto Rico (AST, UTC−4), taken from each version tag's merge commit: v0.10.3–v0.10.8 (Nov 20 → Nov 19), v0.8.3, v0.9.0 and v0.10.0 (Nov 19 → Nov 18), which had the next day's UTC date, and v0.7.11 (Nov 13 → Nov 14), v0.7.12 and v0.7.13 (Nov 13 → Nov 15), and v0.11.3 (Nov 20 → Nov 21, merged into this branch from `master`), which kept a date set before they merged.

### Docs
- `CONTRIBUTING.md` §4, `/review-qa` and `/draft-pr`: the version or changelog date is the day in Puerto Rico, `TZ=America/Puerto_Rico date +%F`.
- `docs/DESIGN.md` §5.5, `docs/VISUAL-DESIGN.md` (Latest changes day, tag and tip card), `CLAUDE.md`, `README.md`, `CONTRIBUTING.md`, the pull request template and the `/draft-pr` and `/review-qa` skills: the new name, files and address.

### Technical
- `tools/check_app.py`: the new name, address and key; days newest first, each over its own versions, with the right count (singular too); no version date left; 15 plus the rest of the last day, also on made-up lists (mid-day, exactly 15, fewer, the 15th as a day's last); the note's number in both languages, and the singular note with one version; the preview card right above the first day.

---

## [0.11.3] — 2026-11-21

### Welcome card and Settings
- **The plus on Add bills is centred on its label on both buttons, at every zoom** (`index.html`, `js/ui.js`, `js/views-settings.js`; #175): after #169 the plus on the welcome card's **Add your bills** still sat about half a pixel low, sat over a pixel high from 175 % zoom up, and in Spanish at phone width sat about a pixel and a half high. The plus and the letters each round to whole screen pixels, and where they land depended on where each button fell on the page, so no fixed nudge suited every language, width and zoom. The plus now sits inside the label's own line (`<span class="btn-label">`), aligned to the text's baseline with `vertical-align: calc(0.334em - 6.25px)` (half the font's capital height, less half the plus, plus a quarter pixel that evens out the rounding at 100–150 %), so plus and letters round together. Measured in Chromium, its ink is within 0.66 px of the capitals' centre (a screen pixel's rounding) on both buttons, in English and Spanish, at 1280 and 390 px wide, at 100, 125, 150, 175, 200, 300 and 500 %. The gap between plus and label stays 8 px.

### Technical
- **Check** (`tools/check_app.py`, `check_plus_centred`): measures the rendered pixels instead of the layout boxes, which missed this (#169's check compared the plus with the line of text, not the letters). A small PNG decoder (`png_pixels`, standard library only) reads the button's screenshot; the plus's ink centre must be within 0.7 px of the first capital's, counting anti-aliased edge rows by how much ink they hold. On `master` it reports +0.7 px on the welcome card.
- **Check** (`tools/check_app.py`, `check_plus_zoom`): the same measurement on both buttons at 100–500 % zoom, in English and Spanish, at 1280 and 390 px wide; within 0.7 px (`PLUS_TOLERANCE`, also used by `check_plus_centred`). Zoom is CSS `zoom` on a 1× page, which rounds to screen pixels the way browser zoom does (device-scale emulation keeps rounding to the 100 % grid). On the previous fixed nudge it fails at most zooms, including Spanish at phone width at 100 %.
- **Check** (`tools/check_app.py`, `check_row_baselines`): in Settings → Your data, the buttons side by side put their labels on one line, so Add bills is neither higher nor lower than Erase data next to it (and Load example bills, while it shows); within 0.5 px, measured on the pixels of each label's first letter, desktop and phone.

---

## 2026-11-20 · #180

### Technical
- **The What's new check passes on a pull request's branch** (`tools/check_app.py`, #178): the check clears the page's pull request number to test the footer, then tested the dot and tip card for "first bills on this version" with it still cleared. The app saved the seen version under `master`'s key, the reload brought the number back (key `pr#N`), and the dot showed, so the check failed on every branch with its number set. It now puts the page's own number back before the dot and card tests, so they run as a real visit does. Checked on `master`'s state (no number) and with a number set.

---

## [0.11.2] — 2026-11-20

### Settings
- **Load example bills only while nothing is saved** (#171; `js/views-settings.js`): **Your data** offered the button even with the person's own bills saved, and one tap replaced them with the 24 example bills without asking. It now shows only when nothing is saved (someone who opened Settings from the welcome screen); with example bills loaded it's hidden too, since they're already there. Adding bills and Erase data are unchanged.
- **The loader refuses with bills saved** (`UI.loadSamples()` in `js/ui.js`): it checks again once the import queue reaches it, so an import saved just ahead of it is never replaced either.

### Docs
- `docs/DESIGN.md` §5.4 and §10: when Load example bills is offered.

### Technical
- **Checks** (`tools/check_app.py`): Settings has no Load example bills with own bills or example bills saved, and has it with nothing saved; `UI.loadSamples()` leaves own bills in place, including when it waits behind an import's question (that check used to expect the example bills to win). `load_samples()` puts the samples back directly when a check has its own bills loaded.

## [0.11.1] — 2026-11-20

### Welcome card and Settings
- **The plus on Add bills lines up with its label** (`index.html`, `.btn.primary .ico`; #169): on the welcome card's **Add your bills** and Settings → Your data's **Add bills**, the plus sat about 2–3 px below the middle of the label's capitals and dropped below its baseline, because the rule pushed it 1 px down on top of the font's own offset. It is now raised 1 px instead, which centres it on the capitals. The header's round Add bills is unchanged.

### Technical
- **Check** (`tools/check_app.py`): on both buttons, desktop and phone, the plus's centre must be within 0.75 px of the label's centre.

---

## [0.11.0] — 2026-11-20

### What's new
- **A What's new page, linked from the footer** (#153, `js/views-whatsnew.js`, `js/whats-new.js`, `js/i18n/whatsnew.js`, `js/ui.js`, `index.html`): the footer reads "EnergíaPR vX.Y.Z · What's new" (ES "Qué es nuevo"; "Preview · PR #N · What's new" on a branch), and the link opens `#/whatsnew`: the newest 15 app versions, newest first, each with its date (written "Nov 19, 2026" in both languages, new `Fmt.dateMDY`) and what the person notices, every line tagged **New**, **Improved**, **Fixed** or **Removed** with an icon (star, up arrow, check, minus) so colour is never the only signal; the version in use carries a **Current version** tag; a version with nothing visible shows one line on what the behind-the-scenes work was ("Behind-the-scenes work: unused code was removed. Nothing changes on screen."); a note closes the list: "Showing the last 15 versions only." The page needs no bills, reads the same at both levels and hides the header's Explain button (new `explain: false` option on `registerView`; the setting is untouched). On a pull request's branch its own unversioned entry shows above the list as **Preview of PR #N · Not released yet** (the title is the same in Spanish), with its side padding kept on phones. Back returns to the page the link was on, and goes Home when the page was opened straight from an address.
- **A dot and a one-time tip card after a release** (`UI.whatsNewPending`, `UI.tipCard` in `js/ui.js`): with the person's own bills loaded and a release they haven't seen, an accent dot follows the footer link (screen readers: "new since your last visit") and a card points at it once the footer is in view: the icon of the release's main change, its one-line summary, **See what's new** and ×. Opening the page or closing the card clears both until the next release. Not on What's new itself nor on the review page. Someone with only the example bills sees neither. Someone who adds their first bills sees neither, then or on later visits to that version: the version they start on counts as seen, and the next release is announced (#168). Someone whose bills were saved before this version, from before What's new, sees it once. Saved data: `utility-bills.whatsNewSeen` (the last version seen; on a branch, the pull request's number), written with a person's first own bills, when the page is opened or the card closed, and removed by Erase data; nothing is written without own bills.
- **Entries** (`js/whats-new.js`): one per version from v0.7.11 (v0.10.3 to v0.10.9 included, which merged while this was open), in English and Spanish, with a one-line summary for the card, or a one-line note on the behind-the-scenes work when nothing visible changed. Every pull request that changes the app adds its entry, unversioned; the version commit sets its version and date.

### Docs
- `docs/DESIGN.md` §5.5 (the page, the entries, the dot and card, what is saved); `docs/VISUAL-DESIGN.md` §4 (the footer), §6 (What's new tag, Tip card); `CLAUDE.md` §1, §3 and §6; `README.md`.
- `CONTRIBUTING.md` §4, §5 and §7 (every app pull request adds its What's new entry; the version commit stamps it; conflicts resolve like the changelog's), the pull request template (a checklist item) and the `/draft-pr` and `/review-qa` skills.

### Technical
- **Checks** (`tools/check_app.py`): the page in both languages at desktop and phone width (up to 15 versions, every version named, the Current version tag on the version in use, the note, every tag chip with icon and label, no sideways scroll, Explain hidden here and back as it was on the next page, Back to the previous page); the footer link after the label (the label still alone in the first span, #144); the data (newest versioned entry matches `index.html`, ISO dates, known tags, both languages); the dot and card rules (first-time visitor and example bills: nothing written, nothing shown; first bills: nothing, then or on the next visit, with the version saved as seen (#168); bills saved before: once; every version with nothing visible has its note in both languages; the card's text and icon, pointing at the link and inside the screen; closing it or opening the page clears both; never on the review page); on a branch, "Preview · PR #N", the dot keyed to the pull request and the preview card outside the 15. What's new sits before Settings in the page loop, since the header checks after it expect Explain.

## [0.10.9] — 2026-11-20

### Importing bills
- **"Add N bills" instead of "Save N bills"** (`js/i18n/import.js`, `js/i18n/core.js`): the review page's button, title ("Check these N bills before adding them"), intro ("…then add them."), empty page, validation toasts and Cancel toast ("Nothing was added.") now say add, as does the Add bills note in Settings ("…before it is added." / "…antes de añadirla.", `js/i18n/settings.js`), matching "Add your bills" where the flow starts, and the toast afterwards says "Added N bills." instead of "Loaded N bills." (ES: Añadir N facturas, "antes de añadirlas", "No se añadió nada.", "Se añadieron N facturas."). "Save" could read as storing the PDF; "Load" sounds technical, and "cargar" also means to upload.
- **The review page says what Add keeps** (`js/views-import.js`, `js/i18n/import.js`, `index.html` import styles): a note with a lock icon directly above **Add N bills** / **Cancel**: "Only the numbers shown on this page are saved in this browser. PDFs were discarded." (ES: "Solo los números que se muestran en esta página se almacenan en este navegador. Los PDF se descartaron."). The note and the buttons form one bar pinned to the bottom, so the note stays next to Add while scrolling. It reads the same with Explain on or off. Before, "Save" could read as storing the PDFs somewhere, and only Detailed said nothing was uploaded. On a computer the note stays on one line; on phones it wraps, and the bar steps aside while a field is being typed in. Closes #78.

### Technical
- **Lock icon** (`UI.icon('lock')` in `js/ui.js`).
- **Docs** (`docs/DESIGN.md` §3.2): what Add keeps, the wording, and where the note sits.
- **Checks** (`tools/check_app.py`): the import toasts read "Added N bills"; the note shows the same text with Explain on and off in both languages, stays in view at the bottom after scrolling to the top of the page, and the "Nothing to check" page has none.

## [0.10.8] — 2026-11-19

### Example bills
- **Example bills as PDFs** (`samples/pdf/2024-11.pdf` … `2026-10.pdf`, new; #64): the 24 example bills also come as synthetic PDFs, so anyone can try **Add your bills** and the review page without a bill of their own. Each is a plain text PDF on US Letter with no logo or utility styling, an invented name, account and meter, **"EXAMPLE BILL - NOT A REAL BILL · FACTURA DE EJEMPLO - NO ES UNA FACTURA REAL"** across the top of every page, a large diagonal **EXAMPLE · EJEMPLO** mark and an "Example 1 / 4 · Ejemplo 1 / 4" footer. Each reads back to its sample, adding up to the cent. Page 4 draws the 13-month history where the parser reads it (#141), so every example bill adds its 13 history months like a real bill. "Try with example bills" still loads `samples/bills.json`: instant and offline.
- **Opened from a file** (`toast.samplesFile`): the message now says to pick the example PDFs in the `samples/pdf` folder (was `samples/bills.json`).
- **Every example bill prints 13 history months** (`tools/make_samples.py`, `samples/bills.json`, `samples/bills/*.json`; #141): the 12 months before the first period (Nov 2023 → Oct 2024) are invented for the page-4 history only, from their own random stream, so the bills from Nov 2024 to Oct 2025 print 13 months and a full page-1 comparison, as a real bill does. The bills' own figures are unchanged. With all 24 example bills loaded, Home and Consumption show those 12 earlier months as history months.

### Docs
- **Q2 revised** (`docs/OPEN-QUESTIONS.md`): example PDFs now exist; the owner still tests the parser against his own bills locally. `docs/DESIGN.md` §3.2 and §10, `samples/README.md`, `README.md`, and `CLAUDE.md` §3 (tree), §7 (the `samples/` exception to the `*.pdf` safety net) and §8. `docs/DESIGN.md` §12.4 drops the Bill Preview line (#141).

### Technical
- **`tools/samplepdf.py`** (new): writes an example PDF from the text `node tools/check_parser.js --print` renders for a bill, with page 4's history drawn at the positions `--items` gives. Deterministic: the same bill always gives the same bytes. `tools/make_samples.py` writes the 24 PDFs after the JSON (the JSON is unchanged).
- **Checks**: `tools/check_parser.js` prints the page-1 comparison's $/kWh to four decimals, as the bill does, and builds its short-history case from a cut-down bill; `tools/check_calc.js` expects the 12 history months before the first bill. `tools/check_samples.py` fails on any file in `samples/pdf/` that isn't byte for byte one the generator writes, so a real bill can't sit there unnoticed. `tools/check_app.py` reads every example PDF in the browser with pdf.js and the parser, with the positioned items as the app passes them: the text must match what it was made from (watermark lines aside), with no warnings, and the bill's id, period, kWh, reading type, current charges, total, clauses, corrected periods and 13-month history must match its sample.

---

## [0.10.7] — 2026-11-19

### Readings
- **One-bill wording** (`js/views-readings.js`, `js/i18n/readings.js`) — with a single bill, Detailed read "None of your 1 bills was estimated" (ES "Ninguna de tus 1 facturas…"), an estimated single bill would read "1 of your 1 bills was estimated", and the timeline's screen-reader label said "Timeline of 1 bills". One sentence now says it: "Your only bill so far was based on a **real reading**.", "Your only bill so far was **estimated** instead of read." or, when its reading type couldn't be read, "We could not read whether your only bill so far was a real reading or an estimate." (ES "Tu única factura hasta ahora…"). The latest-bill line under it no longer repeats it: it is hidden, except for an estimate, where it keeps only "Send your own reading before {date}." (ES "Envía tu propia lectura antes del {date}."). The label reads "Timeline of 1 bill." (ES "Línea de tiempo de 1 factura."). With more bills, nothing changes.

### Technical
- **Unused `--bar-strong` removed** (`index.html`, `docs/VISUAL-DESIGN.md` §5.1, `js/ui.js` comment) — its last user, the Consumption peak bar, moved to `--peak` in v0.7.1, so the token and its `.sw-strong` legend swatch were dead. The swatch-rule test in `tools/check_app.py` uses `--warn-ink` as its dark colour with a hue instead.
- **One helper for a page's charts** (`tools/check_app.py`) — the desktop/phone pass and the reduced-motion pass each had their own draw-then-hover loop; both now use `check_page_charts`, so a rule added to one can't be missed in the other. The reduced-motion pass gains the guard the other had: a page whose charts are all off screen fails.
- `tools/check_app.py` — Readings with one bill (read, estimated, and with a reading type that couldn't be read), in English and Spanish, must show its exact sentence, never "1 bills", and no latest-bill line except "Send your own reading before…" for an estimate.

## [0.10.6] — 2026-11-19

### Settings
- **Erase data keeps the language on screen** (`SettingsView.showCleared` in `js/views-settings.js`, Q23 revised 2026-11-20): Erase data switched the page back to the browser's language and built the message after that, so someone using the app in Spanish got it in English. Now the page and the message stay in the language in use: "Se borraron tus datos de este navegador." It's kept in memory only; the saved language is still deleted, so the next visit opens in the browser's language. Explain still goes back to off. The same holds for a second tab.
- **A delete that fails puts localStorage back** (`SettingsView.restoreLocal`): Erase data empties localStorage before it deletes the database. When that delete failed, the bills stayed in IndexedDB but the language, level and the localStorage copy of the bills were gone, so a reload came back in English, Simple. Now this page's bills, source and salt are written back, and the language and level if they had been saved, so a reload shows the page as it was.
- **Tabs without a database connection hear about Erase data** (`js/init.js`): a tab where IndexedDB is blocked keeps its bills only in localStorage and never gets the database's delete notice, so it kept showing the old bills and could save them back. It now listens for another tab removing the stored bills (`storage` event) and shows the cleared state, like any other tab. A tab that gets both signals shows it once (`SettingsView.clearedElsewhere`), whatever the browser's language.
- No change to what is stored.

### Technical
- **Checks** (`tools/check_app.py`): Erase data in Spanish shows the Spanish message and the page stays Spanish until a reload; a second tab shows the cleared state once, also when its browser is in Spanish; a tab with no database connection shows it too; a delete that fails keeps localStorage, and a reload keeps the language and level. Three of these fail on the previous version.

## [0.10.5] — 2026-11-19

### Header
- **Explain and Add bills are round icon buttons, Explain first** (#155; `UI.renderHeader` and `UI.explainButton` in `js/ui.js`, `.btn.round` in `index.html`): the header's two actions are circles the size of the other controls (`--ctl`, 44 px on touch screens): Explain with the bulb, white with a grey outline, then Add bills with the plus. Their names are their `aria-label`s and show in a small tooltip on hover and keyboard focus, like the data tag's, and Esc hides it until the button is left (`js/init.js`); Explain keeps `aria-pressed`. In the phone menu the two sit on the right of their row at 44 px, with no tooltip (no hover there). Settings keeps its labelled **Turn on** / **Turn off** button.
- **Explain stays white when on**: only the bulb lights up, so switching Explain changes nothing else in the header (it used to take the data tag's grey).

### Docs
- `docs/VISUAL-DESIGN.md` §2 and §4: the round buttons, their order, the tooltip and the phone row.

### Technical
- **Checks**: `tools/check_app.py` checks the order (Explain, then Add bills), the labels and tooltips in both languages, that both are equal circles, that Explain is white in both states, that switching Explain moves nothing in the header, that Esc hides a tooltip (and still closes the phone menu), and reads Add bills' name from its label.

## [0.10.4] — 2026-11-19

### Header, Home, Settings
- **Add bills is the blue button everywhere, in every data state** (#154; `js/ui.js`, `js/views-settings.js`, `js/i18n/core.js`, `index.html`): the header's Add bills stays the primary (solid blue) button once the person's own bills are loaded, and keeps its label **Add bills** / **Añadir facturas** (the outlined "Add more bills" / "Añadir más facturas" is gone, with its string `shell.addMore`). On the welcome card, **Add your bills** is now the blue button with a plus and comes first; **Try with example bills** is plain and second. In Settings → Your data, **Add bills** is blue with a plus and comes first; **Load example bills** and **Erase data** are unchanged. The plus on a full-size primary button is drawn as heavy as the bold label (`.btn.primary .ico`).

### Docs
- `docs/VISUAL-DESIGN.md` §4: one rule for Add bills.
- `docs/OPEN-QUESTIONS.md`: the 2026-11-19 decision (Add bills always blue, revises Q22).

### Technical
- **Checks**: `tools/check_app.py` expects Add bills blue and labelled "Add bills" with the person's own bills loaded, and Add bills first and blue on the welcome card and in Settings → Your data.

## [0.10.3] — 2026-11-19

### Technical
- **Samples follow LUMA's period convention** (`tools/make_samples.py`, `samples/`): each period now starts on the previous bill's reading date, so consecutive bills share a date, and `days` counts the days between the two dates, as the owner's real bills do (`docs/BILL-FORMATS.md`, Layout differences recorded). Every start date and bill id moves one day earlier (`bill_2025-12-13` → `bill_2025-12-12`, …); no kWh, rate, amount, day count or other figure changes, because the old inclusive count equals the new one. `parserVersion` is now `sample-1.4`.
- **Calculations** (`js/calc.js`): a corrected period with no original bill stands in with the days between its dates, not one more; the missing days between two bills are the days between one's end and the next's start (0 when they share a date). Gaps are still flagged after more than a week.
- **Checks**: `tools/check_calc.js` uses the new ids and checks a stand-in's days; `tools/check_parser.js` renders the samples' own start in the LUMA layout.

### Docs
- `docs/DESIGN.md` §4 (example id and start) and §10, `samples/README.md` (coverage Oct 11 2024 → Oct 11 2026), `docs/BILL-FORMATS.md` (the differences table now lists the samples and `js/calc.js` as done).

## [0.10.2] — 2026-11-19

### Settings
- **"Clear everything" is now "Erase data"** (#148; `js/i18n/settings.js`): the button in **Your data** names what it removes. Spanish **Borrar todo** is now **Borrar datos**. The words around it follow: the confirm reads "This erases all bill data and settings saved in this browser. It can't be undone." (ES "Esto borra todos los datos de facturas y la configuración guardados en este navegador. No se puede deshacer.") and its button is **Erase data** (was "Delete everything"); the toasts say "Your data was erased from this browser." (ES "Se borraron tus datos de este navegador."), also when it was done in another tab; the "close your other tabs" and "could not be" messages say erasing/erased; Settings → Privacy says "Erase data" removes your bills. What the button erases is unchanged.
- **The Erase data button is a soft red** (`index.html`, new tokens `--danger-ink` `#B5474B`, `--danger-line` `#CF7376`, `--danger-bg` `#FDF2F2`): text and border in red, a pale red background on hover, instead of the amber used for warnings. Text contrast 5.3:1 on white, 4.8:1 hovered; the border 3.3:1. The confirm under it stays amber.

### Docs
- `docs/VISUAL-DESIGN.md` §5.1 lists the three new colours.
- `CLAUDE.md` §4 and §7, `docs/DESIGN.md`, `docs/VISUAL-DESIGN.md`, `docs/OPEN-QUESTIONS.md` (Q23), the pull request template and code comments use the new name. Code names such as `DB.clearAll()` stay. Older entries in this changelog keep the name they shipped with.

### Technical
- **Checks**: `tools/check_app.py` checks that the button and its confirm read **Erase data** / **Borrar datos**; its messages use the new name.

## [0.10.1] — 2026-11-19

### Fixed
- **The app opens with an ad blocker on** (#146): ad-block lists block any file named `fingerprint.js`, because the name usually means a browser-fingerprinting tracker. Ours only hashes each bill to catch duplicates, but without it the boot stopped and the page stayed blank: no Home, no Add bills, no Explain. The file is now `js/bill-hash.js`. Its object keeps the name `Fingerprint`, since blockers match file names, not code, and saved bills keep their `fingerprint` field, so nothing stored changes.
- **A file that doesn't load says so** (`js/init.js`, `shell.blocked` in `js/i18n/core.js`): when one of the app's files is missing at start (an ad blocker, a dropped connection), the page shows "Part of EnergíaPR didn't load, so the page can't open. If you use an ad blocker, allow this site and reload the page." instead of staying blank. In Spanish when the visitor's language is Spanish; in both languages when the translations are what's missing. Chart.js alone missing doesn't stop the app: it opens as before, without the charts.

### Docs
- `CLAUDE.md` §3, §7 and §8, `docs/DESIGN.md` §3.3 and `.claude/skills/review-qa/SKILL.md`: the new file names, and the rule that no file the site serves may be named like a tracker.

### Technical
- **Checks**: `tools/check_fingerprint.js` is now `tools/check_bill_hash.js`. `tools/check_app.py` blocks a file the way an ad blocker does (`bill-hash.js`, `ui.js`, `views-import.js`, the shell's translations, `core.js`) and expects the notice, in the right language, instead of a blank page, and with only Chart.js blocked expects the app to open; and it fails when a file the site serves has a name ad-block lists match (fingerprint, analytics, track, beacon, telemetry, advert, ad or ads).

## [0.10.0] — 2026-11-18

### Import
- **The 13-month history printed on each bill is read** (#104, `ParserLuma.history` in `js/parser-luma.js`, `PdfText.itemsOf` in `js/pdf-text.js`, `UI.openImport` in `js/ui.js`): page 4's two charts (kWh bars, and cost per kWh under them) are read from the text layer by position, each value paired with the nearest month label of its own chart, for both bill formats (layout verified on real bills of both formats, without committing or quoting them). `history13` now holds 13 months (`ym`, `kwh`, `costPerKwh`, type `unknown`: the colour that marks the reading type doesn't reach the text). When the page can't be read in full, the months read are kept and the review page says so (`import.warn.parse:history`); a PDF without page 4 gets the same warning and saves without a history. Bills saved before this change carry no history; re-adding the PDF adds it to the bill already saved (`UI._addNow`: the content fingerprint doesn't cover the history, so the bill counts as already here and only its history is filled in, with a toast saying so, `toast.historyAdded`).

### Home, Consumption
- **Months from a printed history** (`Calc.history`, `Calc.historyRow`, `Calc.timeline` in `js/calc.js`; `UI.historyNote` in `js/ui.js`; `js/views-home.js`, `js/views-consumption.js`; `status.history`, `history.*` in `js/i18n/core.js`, `cons.note.history.days` in `js/i18n/consumption.js`): with one bill added, the 12 months before it appear on Home's chart and Consumption's **kWh a day, by month** as lighter bars (`--bar-light`), **From your bill's history** / **Del historial de tu factura** in the legend and tooltip. Home's title and the price line count only bills; Consumption draws a printed month at its kWh ÷ the calendar month's days and keeps it out of the KPIs, trend and year-over-year table. With printed months among its bars, Consumption's footnote says "One bar per month" and its chart label "for each month" (`cons.foot.perMonth`, `cons.season.ariaMonths`). Simple says so in the footnote; with Explain on, a note names the bill the months come from. A month with its own bill always uses the bill; among printed histories, the newest bill's wins, month by month; a disagreement either way is listed in that note. Readings and Costs leave history months out. The history goes with its bill: deleting it, or Clear everything, removes the months.

### Docs
- `docs/DESIGN.md` §3.2, §3.3, §4, §5.1, §5.2 and §12.4; `docs/BILL-FORMATS.md` (page 4: how the values are paired, and what's assumed rather than verified); `CLAUDE.md` §3, §4 and §8.

### Technical
- **Checks**: `tools/check_parser.js` renders page 4 as positioned items (labels on one row, the year on the first and last, values listed by bar height, cents or dollars, a decoy figure above the heading and y-axis ticks left of the bars) and round-trips every sample with a 13-month history; `tools/check_calc.js` covers the newest-wins and bill-wins rules, the timeline fill and the month lengths; `tools/check_app.py` pushes a test PDF with that page through pdf.js and the review page (and one without page 4, which warns and still saves), then checks Home and Consumption with one bill, two bills a year apart, a disagreeing history, deletion and Clear everything, in both languages and levels, desktop and phone. New `tools/check_history_local.js` for the owner's real bills: pass/fail per file and whether overlapping months agree across bills, never a figure.

## [0.9.0] — 2026-11-18

### Adding bills
- **PDFs only** (`UI.openImport`, `UI.importFiles` in `js/ui.js`; #63): bills come in only as the PDF the utility sends. The file picker offers PDFs only, and the `.json` way in (`UI.importText`, a bill list or an app export) is removed. "Add your bills (PDF or .json)" is now "Add your bills" on the first screen and in Settings.
- **A file that isn't a PDF is named and turned away** (`js/i18n/import.js`, `js/views-import.js`): chosen or dropped on its own, a message says "“notes.json” isn't a PDF. Only bills in PDF format can be added." (or "None of these 2 files is a PDF…"). Chosen together with PDFs, the PDFs are read as usual and the other file gets its own card on the review page saying it was skipped, with a **Remove** button (`import.removeFile`; ES **Eliminar**). Before, a `.json` file was imported and any other file was ignored with "No PDF or .json file was chosen."

### Settings
- **Export (.json) removed** (`js/views-settings.js`, `Fingerprint.forExport` in `js/fingerprint.js`; #63): export existed only to be re-imported, and the bill PDFs already do that job, through the review page. The Data note and the Clear everything warning drop their export wording; the warning ends at "It cannot be undone.", since the app never keeps the PDFs. Bills already saved in a browser are kept as they are.
- **Opened from a file** (`toast.samplesFile`): the message no longer suggests adding `samples/bills.json`; it says to open EnergíaPR from its web address.

### Docs
- `docs/DESIGN.md` §3.2 (option C removed), §3.3 and Settings; `docs/OPEN-QUESTIONS.md` Q1; `CLAUDE.md` §4, §6 (no export file names) and §8.

### Technical
- **Checks**: `tools/check_app.py` adds bills through `UI.addBills` instead of `UI.importText`; new checks that the picker accepts PDFs only, that a `.json` file alone (English) and two non-PDF files (Spanish) are named and turned away without opening the review page, and that a `.json` chosen with a PDF gets a skipped card. The export checks there and in `tools/check_fingerprint.js` are retired; the bills-with-no-account-number check now builds them directly.

---

## [0.8.3] — 2026-11-18

### Settings
- **"Preview · PR #N" on a pull request's branch** (#144, `appLabel()` in `js/core.js`, `shell.preview` in `js/i18n/core.js`, replacing `shell.pr`): while `data-pr` holds a number, the footer and Settings → About read only `Preview · PR #N`, with no app name and no version, the same in English and Spanish. A branch's version is set only just before merging, so the version it showed was `master`'s and could mislead testers. On `master` both still read "EnergíaPR vX.Y.Z". How `data-pr` is set and cleared is unchanged.

### Docs
- `CONTRIBUTING.md` §4 (Drafts): a branch's footer and Settings → About read "Preview · PR #N" (the same in English and Spanish), with no version.
- **The app is live** (#129 follow-up): `README.md` (Status links mienergiapr.com; Hosting says the steps were done on 2026-11-19 and how to let someone in), `CLAUDE.md` §2, `docs/DESIGN.md` (Hosting) and `docs/OPEN-QUESTIONS.md` (Q9, repository-visibility row) and the comment at the top of `.github/workflows/deploy-pages.yml` no longer say hosting is off.
- `README.md`: the version line drops "(in development)"; 0.x versions are official releases too (`CONTRIBUTING.md` §7).

### Technical
- **Checks** (`tools/check_app.py`): with `data-pr` set, the footer label and a line of Settings → About read exactly `Preview · PR #N`, with no version, in both languages and levels, at desktop and phone width; without it they read "EnergíaPR vX.Y.Z" and contain no "PR #".

## 2026-11-19 · #129

### Technical
- **Publish to GitHub Pages at the app's own domain** (`.github/workflows/deploy-pages.yml`, #116): on every merge to `master` (and on demand from the Actions tab), a workflow copies only the files the app loads (`index.html`, `js/`, `fonts/`, `reference/`, `fuel-prices/`, `samples/bills.json`) and deploys them to GitHub Pages. Docs, tools, per-month samples and PDFs are never published; the run stops if a PDF would be, or if `index.html` still has the `X.Y.Z` placeholder or a pull request number (`data-pr`). The custom domain is set in Settings → Pages, so the workflow doesn't name it. It does nothing until the owner switches Pages on and sets the repository variable `DEPLOY_PAGES` to `true`, so merges stay green meanwhile. Actions pinned to full commit SHAs.

### Docs
- `README.md` (new **Hosting** section with the owner's one-time steps, the Access bypass that lets certificate renewals through, and what to do if GitHub still can't renew behind the proxy), `CONTRIBUTING.md` §7 (the app files are also the deploy list), `CLAUDE.md` §2, §3, §6 and §7, `docs/DESIGN.md` (Hosting) and `docs/OPEN-QUESTIONS.md` (Q9 and the repository-visibility row): where the app is hosted, how it is deployed and what is published. Q9 records the owner's choices: mienergiapr.com, with mienergiapr.app redirecting to it, and a Cloudflare Access sign-in in front of the site for now (README's Hosting steps say how and in what order).

## [0.8.2] — 2026-11-18

### Settings
- **Settings no longer moves when Explain is switched** (#128, `js/ui.js`, `js/views-settings.js`): turning Explain on raised the space between page sections from 24 to 28 px on every page, so the Settings cards dropped 4 px with nothing new to show. A page can now say it reads the same at both levels (`oneLevel` in `registerView`); Settings does, so it keeps the Simple spacing. Pages with Detailed content are unchanged.

### Docs
- `docs/VISUAL-DESIGN.md` §4: a page with no Detailed content keeps the 24 px gap.

### Technical
- **Checks** (`tools/check_app.py`): at desktop and phone width, the first Settings card stays put on the page when Explain is switched, and every other page still follows the level (`level-simple` or `level-detailed` on `#main`). The comment on `registerView` says `oneLevel` sets the layout only, so a `oneLevel` page must not use `isDetailed()` or `tl()`.

## 2026-11-18 · #143

### Workflow
- **Explain, not More detail, in the workflow docs** (`.github/pull_request_template.md`, `CONTRIBUTING.md` §4, `.claude/skills/draft-pr/SKILL.md`, `.claude/skills/review-qa/SKILL.md`, `.github/ISSUE_TEMPLATE/bug.yml`, `.github/ISSUE_TEMPLATE/feature.yml`): screenshots, issue forms and QA now ask for Explain off and on, the button that replaced the More detail switch in #140 (#142). The QA hints note that the button shows only once bills are loaded, and the bug form also names its Spanish label, *Explicar*.

## [0.8.1] — 2026-11-18

### Settings
- **The pull request's number while on its branch** (#121, `appPr()` and `appLabel()` in `js/core.js`, `data-pr` on `index.html`'s `<html>` tag, `shell.pr` in `js/i18n/core.js`): the footer and Settings → About read "EnergíaPR vX.Y.Z · PR #N" while a pull request's branch is being tested, in both languages and levels, so it's clear which one is on screen. On `master`, `data-pr` is empty and only the version shows. `/draft-pr` sets the number in a commit right after opening a draft that changes app files, and the version commit before merging clears it. `set.about.version` is replaced by `appLabel()`. Exports keep the version only.

### Docs
- `CONTRIBUTING.md` §4 (Drafts, Before merging), §5 and §7 (Tags), `.claude/skills/draft-pr/SKILL.md` (step 5.4) and `.claude/skills/review-qa/SKILL.md` (step 5.2): the new step and the clearing.

### Technical
- **Tagging** (`tools/tag_versions.py`): a merge to `master` whose `index.html` still has a pull request number tags nothing and fails the run, like a leftover `X.Y.Z`. Checks in `tools/check_tag_versions.py` (28/28).
- **Checks** (`tools/check_app.py`): footer and Settings → About show the version alone without `data-pr` and "· PR #N" with it, in both languages and both levels, desktop and phone.

## [0.8.0] — 2026-11-18

### Header
- **Explain button** (#125, `js/ui.js`, `js/views-settings.js`, `index.html`): replaces the More detail switch in the header, the phone menu and Settings. Same size, shape and type as Add bills, white with a grey outline, placed right after it; a light bulb before the label is an outline when off and lit yellow (fill, orange outline, rays) when on; the button turns the data tag's grey when on. The label stays "Explain" / "Explicar" in both states; the tooltip is unchanged. With no bills loaded the button isn't shown (nothing to explain), and small phones then keep the wordmark, since no tag needs the room. The setting behind it (`detailLevel`) is unchanged, so nothing saved is affected. The Settings card is now titled **Explain** / **Explicar**, its button reads **Turn on** / **Turn off** (**Activar** / **Desactivar**) with the bulb lit for Turn on, and its text says what each state shows and points to "the Explain button at the top".
- **Gear menu** (#122): the gear opens a menu with **Language** (an EN | ES pill, the same setting as Settings → Language), **Word guide** and **Settings**; the book button leaves the header. It closes on a choice (Settings too, when it is already open), Esc (focus goes back to the gear) or a click outside; switching the language keeps it open. It is a disclosure (a button with `aria-expanded` over ordinary buttons and links), not an ARIA menu. On phones the three rows sit at the end of the open menu, after **Add bills** and **Explain**, which share one row. Settings is **Configuración** in Spanish (was "Ajustes").
- **Word guide** (#127): the definitions panel is titled **Word guide** / **Guía de palabras** (was "What the words mean"), matching its menu row; a click or tap outside closes it with a short fade (none under reduced motion), and reopening it during the fade keeps it open; a click inside keeps it open.
- **Data tag** (#126): **Example bills** gets an orange ring instead of the filled amber dot; **Your bills** keeps the green dot. The tag is as tall as the buttons (36 px, 44 px on touch screens).
- **Copy** (`js/i18n/core.js`, `js/i18n/settings.js`): `shell.explain`, `shell.explainTip`, `shell.gearMenu`, `shell.language`, `set.level.on`, `set.level.off` added; `shell.moreDetail` and `shell.moreDetailTip` removed; `defs.title`, `tab.settings` (es), `set.title` (es), `set.level.title` and `set.level.text` changed.

### Docs
- `docs/OPEN-QUESTIONS.md`: the 2026-11-17 decisions (Explain button, gear menu, Word guide, data tag), revising Q22 and Q23. `docs/VISUAL-DESIGN.md` §1–§4, §5, §6 and §9, `docs/DESIGN.md` §1, §5 and §5.4, `README.md` and `CLAUDE.md` §2–§4 describe the new header.

### Technical
- **Checks** (`tools/check_app.py`): on every page, both languages and levels, desktop and phone: Explain's label, pressed state, bulb and height against Add bills, and toggling; the gear menu's rows, language switching both ways, Esc and click outside; the Word guide's title, click inside, click outside with the fade, and Esc; the example tag's hollow ring; no button label wraps in the phone menu; Settings' Explain card and Language follow the header.

## 2026-11-18 · #139

### Docs
- **Design images and screenshots in pull requests** (#138) — the pull request template gets an optional **Design** heading under **What changed**, before **Behavior**, for the boards agreed on a design canvas; **Behavior** now shows screenshots of the build and where it differs from the design. The images live on the new `design-images` branch, one folder per issue, which never merges, so `master` and the Pages site don't grow; links point at a commit so they keep working after a branch is deleted. `CONTRIBUTING.md` §3 (the branch) and §4 (Images), and `CLAUDE.md` §0, which replaces "screenshots can't be attached from a session" with how Claude adds them (after asking for access to the contributor's Downloads folder). Designs go in pull requests only, never in issues. Pull request descriptions may now fold long content, such as tall images, into collapsed `<details>` blocks (`CONTRIBUTING.md` §4).

### Technical
- `/draft-pr` gets a step that exports the agreed boards, takes the screenshots, commits them to `design-images` and links them in the description.

## 2026-11-18 · #137

### Docs
- **`screen: phone` label** (`CONTRIBUTING.md` §2, Labels): lists the new label and when to add it: the work changes how the app looks or works on a phone (the phone menu, narrow-screen layouts, touch sizes, the on-screen keyboard), not just tested at phone width. Like a page label, it doesn't mean phones only. Closes #136.

## [0.7.16] — 2026-11-18

### Shell
- **Data tag beside the phone menu button** (`index.html`, `js/ui.js`) — at 760 px and narrower the tag that says whose data is on screen sat inside the closed menu, so with the banner gone nothing on screen said the figures were invented. It now stays beside the menu button with its full label (**Example bills** / **Your bills**, *Facturas de ejemplo* / *Tus facturas*) and dot; the menu no longer repeats it. The phone header keeps to one line down to 320 px (8 px between items); at 400 px and narrower the logo is the mark alone, without the wordmark, so the full label fits. `docs/VISUAL-DESIGN.md` §4 updated.
- **The tag's count shows on hover, tap and keyboard focus** (`index.html`, `js/ui.js`, `js/init.js`) — the count ("24 example bills") was a native `title` tooltip, which never shows on touch screens and only after a pause with a mouse. It is now a small ink tooltip under the tag, shown right away on hover, on a tap and on keyboard focus; a tap elsewhere hides it, and Esc hides it until the tag is left. On phones it lines up with the header's right edge so it never runs off the screen. `docs/VISUAL-DESIGN.md` §4 updated.
- **Phone menu closes when you tap the tab you're on, the logo or Add bills** (`js/init.js`, `js/ui.js`) — the menu only closed when the page changed, so tapping the tab already open, the logo on Home, or **Add bills** (which opens the file picker) left it open over the page. One click listener on the header now closes it for any link there (tabs, the logo, Settings) and **Add bills**, and moves keyboard focus to the menu button, since the tapped control is re-rendered away (as Esc already did). `docs/VISUAL-DESIGN.md` §4 updated.

### Technical
- `tools/check_app.py` — exactly one data tag is visible at each width, with its full label, on phones beside the menu button with the menu closed, and the phone header stays on one line at 390 and 320 px (wordmark hidden at 320, shown at 420).
- `tools/check_app.py` — the tag's tooltip shows the count on hover and on a tap (also on a touch screen with no hover), stays inside the screen, and hides on a tap elsewhere and on Esc.
- `tools/check_app.py` — on phones, the menu must close after tapping the current tab, the logo on Home and **Add bills**, with focus on the menu button; with the menu open, still exactly one data tag is visible.

## 2026-11-17 · #111

### Technical
- **Help for the tagging script** (`tools/tag_versions.py`): `-h` and `--help` print its usage and stop. Before, the script ignored options it didn't know, so asking for help ran it for real and tagged every untagged version in the current branch's history (locally; nothing is pushed without `--push`). The usage lists the new option. Closes #110.
- **Checks** (`tools/check_tag_versions.py`): both options on a throwaway repository with untagged versions print the usage, exit 0 and create no tag. They fail on the previous version.

## [0.7.15] — 2026-11-17

### Consumption
- **Bar values no longer run together on phones** (#102, `js/views-consumption.js`, `UI.chartBox` and `ChartKit.barValues` in `js/ui.js`): on **kWh a day, by month**, the values of two neighbouring tall bars could touch on a phone and read as one number ("47.347.3"): the chart was squeezed into 760 px, so each bar (21 px) was narrower than its value ("47.3" is 28 px at 11 px). Each month now gets at least 42 px, so with many months the chart scrolls further sideways instead: bars are 30 px on phones, every value fits inside its bar at the usual size, with its decimal, and about 7 months are in view instead of 10. `UI.chartBox` takes an optional minimum width for this. As a backstop for values too long to fit even so, one that would come within 4 px of a value already drawn is left out (the tooltip still shows it), placing the Highest month first, then newest to oldest. Desktop is unchanged. A side effect: in Spanish, the AC-season band's label ("Temporada de aire acondicionado") is no longer cut off on phones.

### Docs
- `docs/VISUAL-DESIGN.md` §7: the chart's minimum width per month and the backstop.

### Technical
- **Checks** (`tools/check_app.py`): on phones, every value is labelled, fits inside its bar and touches none; with values too long to fit, some are left out while the amber and newest bars keep theirs; on desktop every bar is labelled. The plugin keeps the labels it drew on `chart.$epBarValues` for this.

## [0.7.14] — 2026-11-17

### Technical
- **`Calc.seasonality` removed** (#114): since v0.7.13 the Consumption chart draws `Calc.timeline`, and no page called `Calc.seasonality` (the mean kWh a day per calendar month) any more. Removed from `js/calc.js` with its check in `tools/check_calc.js`; `CLAUDE.md` §3 describes `calc.js` without it. No change in the app.

## 2026-11-17 · #113

### Docs
- **Claude branch ruleset** (`CONTRIBUTING.md` §6): records the target of `Block Claude from pushing random branches`, `claude/**/*`, set by @gitluis on 2026-11-15, instead of saying it blocks nothing yet; GitHub shows 0 branches whenever none of them exist. Closes #112.

## 2026-11-17 · #124

### Docs
- **When a pull request gets its version** (`CHANGELOG.md`): #120's entry said a pull request marked ready "gets its version then". It now says the pull request keeps its `X.Y.Z` placeholders when marked ready and gets its version just before merging, as `CONTRIBUTING.md` §4 says (#123).

## 2026-11-17 · #120

### Docs
- **When 1.0.0 ships** (`CONTRIBUTING.md` §7, Q11 in `docs/OPEN-QUESTIONS.md`): 1.0.0 is the first usable release, and it now has a list. It ships when the app is hosted at its own domain, PDF import works for the supported utility, every built page is complete in English and Spanish, and the privacy pages are live. The pull request that completes the last item takes 1.0.0 (#117).
- **Collaborators can mark a pull request ready** (`CONTRIBUTING.md` §4, `.claude/skills/draft-pr/SKILL.md`, `.claude/skills/review-qa/SKILL.md`): @gitluis or a collaborator (someone with write access to the repository) can open a pull request ready for review or mark a draft ready. Before, only @gitluis could. A pull request marked ready keeps its `X.Y.Z` placeholders; it gets its version just before merging (#117).
- **Versions are set just before merging** (`CONTRIBUTING.md` §4, §5, §7, `.github/pull_request_template.md`, both skills): a pull request keeps `X.Y.Z` until one commit sets the next version after `master`'s, right before it merges, so numbers are no longer renumbered when another pull request merges first. Its **Suggested version** names the bump from the start, e.g. `vX.Y.Z (minor, Y)`. `/review-qa` adds the version commit, `--no-merge` runs included, so a pull request can then be merged with GitHub's button. Pull requests numbered before this rule get the next version the same way, replacing their old number (#117).
- **Changes with no app change get no version** (`CONTRIBUTING.md` §4, §7, `CLAUDE.md` §9, both skills, `.github/pull_request_template.md`, `tools/tag_versions.py`, `tools/check_tag_versions.py`): only a change to what the app loads (`index.html`, `js/`, `fonts/`, `reference/`, `fuel-prices/`, `samples/bills.json`) gets a version. Anything else, such as docs, skills, workflows or `tools/`, keeps its entry here headed with the merge date and its number (`## YYYY-MM-DD · #N`) and gets no tag. The tagging script skips those merges, and fails one whose dated entry still has a placeholder or that changes app files (#117).

## [0.7.13] — 2026-11-15

### Consumption
- **"kWh a day, by month" runs oldest to newest** (`js/views-consumption.js`, `Calc.timeline` in `js/calc.js`): one bar per bill, oldest on the left and newest on the right, for the latest 24 months at most, with a year label under the first bar and each January as on Home. Before, the chart had 12 fixed bars, January to December, each averaging that month across years: with bills that crossed New Year but covered less than a year, newer bills showed up before older ones with no year, so it read as if all were from one year (#59). A missing bill keeps an empty slot for each month it leaves out, and two bills that end in the same month (reading dates drift) both keep their bar. The AC-season band shades each June–October stretch shown, and its legend entry only appears when one is shown. The amber bar is now the Highest tile's bill, so tile and chart always agree; its **Highest month** legend entry shows only when that bill is on the chart.
- **Copy** (`js/i18n/consumption.js`, English and Spanish): the footnote says "One bar per bill, oldest to newest" (plus "your latest 24 months" when older bills are left out, which Detailed says in a note of its own) instead of "Average of your bills for each month"; the Detailed subtitle and the chart's screen-reader label name the highest and lowest bills with their year.

### Docs
- `docs/DESIGN.md` §5.2 and §6, `docs/VISUAL-DESIGN.md` §7 and §8.2: the chart described as a timeline of bills.

### Technical
- **Checks** (`tools/check_calc.js`, `tools/check_app.py`): `Calc.timeline` order, gaps, two bills ending in the same month and the 24-month cap; on the page, six bills crossing New Year in order with their years, the AC bands for two years of example bills, the amber bar on the Highest bill, the left-out-bills footnote and Detailed note, and no **Highest month** legend entry when no bar is amber.

## [0.7.12] — 2026-11-15

### Docs
- **Docs describe what is built** (#57): the docs now say what the app does today, not what it will do.
  - `README.md` opens with the title and its purpose right after it. "What it will do" becomes **What it does**, covering only Home, Consumption and Readings. Status and the button names ("Try with example bills", "Add your bills") match the app.
  - `docs/DESIGN.md`: a new **§12 Not built yet** holds the Costs, Fuel Check and Big Consumers specs (were §5.4–5.6), fuel and appliance data, the fuel lag, the printed 13-month history, the overlap check and the unbuilt Settings items. Settings becomes §5.4 and describes what it has. The status line no longer says "nothing implemented". §9 describes the real i18n files (`js/i18n/<area>.js`, `.one` / `.other` plurals), and §8 the one reference file, `reference/household-kwh.js`.
  - `CLAUDE.md`: §1 and §3 list only real pages and files (no `views-costs/fuel/consumers.js`, fuel-price or appliance files), and §3 now lists every file in `tools/`, including `tag_versions.py` and `check_tag_versions.py`; §4 and §6 drop rules and view ids for pages that don't exist.
  - `docs/VISUAL-DESIGN.md`: three tabs in the header; no theme option in Settings; the Home flags row lists the missing-months flag. `docs/BILL-FORMATS.md` marks the generation mix and the bill's pie as belonging to unbuilt pages. `docs/OPEN-QUESTIONS.md` Q19 and `samples/README.md` match the app.
  - `js/views-settings.js`, `js/i18n/settings.js`: comments point to DESIGN.md §5.4 (comments only, no behaviour change).

## [0.7.11] — 2026-11-14

### Docs
- **Issues are the backlog** (#71, #72): bugs, features and tasks are filed through issue forms (`.github/ISSUE_TEMPLATE/bug.yml`, `feature.yml`, `task.yml`), and `config.yml` turns blank issues off. Every form asks for related issues and has a required privacy checkbox, and the Feature form requires *What the user would see* ("nothing visible" is an answer); page and priority stay labels. The PR template (`.github/pull_request_template.md`) now has an **Issues** section, right after the Summary, listing what the PR does about each related issue, leaves the problem and its reproduction steps to the issue, renames **Found issues, not fixed yet** to **New issues found**, adds a *Done when* checklist item per closed issue, and ends with the session link only.
- **Workflow rules in `CONTRIBUTING.md`** (#73): issues, labels, assignee, branches, pull requests, drafts, stacks, syncing, approval, the ruleset and versioning (from `CLAUDE.md` §9) now live in one file for every contributor, each rule written once. New rules: every pull request closes at least one issue; one goal per issue; branch names start with the issue number when the work closes one; priority is required on bugs and allowed on any issue; won't-fix issues are closed as not planned; an issue stays unassigned until someone picks it up, and a decision for @gitluis is asked for with a mention; a pull request explains its effect on other pull requests in its own description, never in theirs, and when it must merge before an existing one it sets `Blocked by` on that one's issue, and `/review-qa` holds a merge while any issue the PR closes is blocked by an open issue, reading each closed issue's GitHub dependencies (one request per issue, never the other descriptions). Dropped: the exceptions for #30's branch name and for stacks open on 2026-11-03. `README.md` and `docs/OPEN-QUESTIONS.md` point to it, with the decision recorded (2026-11-10). The rules v0.7.9 and v0.7.10 added to `CLAUDE.md` moved there too: the `Version tags` ruleset (§6), and **Tags** with the pinned-actions rule (§7); the tagging workflow's header comment (`.github/workflows/tag-versions.yml`) points to §7. §6 records the three rulesets by their names on GitHub: `Block force-push to master` (called `master` before, also in Q10 of `docs/OPEN-QUESTIONS.md`), `Version tags`, and `Block Claude from pushing random branches`, which doesn't target any branch yet.
- **`CLAUDE.md` §0 is Claude-only rules** (#73, #76): read `CONTRIBUTING.md` first; issues and pull requests only on a contributor's go; check out a pull request's branch and never use a random branch name; commits keep Claude as author with the `Claude-Session` trailer; descriptions, issue bodies and comments end with `Session: <link>` only; the three skills. §3 lists the new files; §9 points to `CONTRIBUTING.md` §7.
- **Skills work from issues** (#74, #75): new `/new-issue` (`.claude/skills/new-issue/SKILL.md`) files one issue from a conversation with its form's headings, labels, and related issues (and GitHub dependencies), left unassigned unless the session's person is taking it now. `/draft-pr` stops when the work has no issue (it never files one), fills the **Issues** section and the *Done when* checklist, names a new branch from the issue, and assigns the issues it closes to the session's person, the GitHub account the session acts as (`CLAUDE.md` §0). `/review-qa` stops on a PR that closes no issue, holds the merge while a `Blocked by` issue is open, checks each closed issue's *Done when*, posts proposed new issues as one PR comment to file on a contributor's go, and merges only when @gitluis typed it. Claude can now run all three when a contributor asks (`disable-model-invocation` removed).
- **`/review-qa` desk-checks the QA steps it may not carry out** (from #47, closed into this PR): a step that starts a skill, or needs @gitluis's own bills, a real device or his judgement, is checked against the files and facts it depends on and marked Skipped with the reason, or Fail when the check shows the step can't work, instead of being skipped silently.

---

## [0.7.10] — 2026-11-13

### Technical
- **Pinned checkout action** (`.github/workflows/tag-versions.yml`): `actions/checkout` is pinned to the commit of v7.0.1 (`3d3c42e`) instead of the moving `@v4` tag, so a new release can't change what the tagging workflow runs without a PR here. v7 runs on Node 24, which also clears the warning GitHub showed on every run because v4 targets Node 20, which GitHub is retiring. The version is kept in a comment next to the hash.

### Docs
- **Pinned actions rule** (`CLAUDE.md` §9, Tags): actions in workflows are pinned to a full commit SHA, with the version in a comment beside it.

## [0.7.9] — 2026-11-10

### Technical
- **Version tags** (`.github/workflows/tag-versions.yml`, `tools/tag_versions.py`): every version merged to `master` now gets an annotated `vX.Y.Z` tag on the merge commit that shipped it, so GitHub Releases can be made from them later. The workflow runs on every push to `master` and from the Actions tab (a run started on any other branch does nothing), and tags every merge not tagged yet, dated to its merge with the PR title as its message. The 35 versions already merged (v0.1.0 → v0.7.8) were tagged on 2026-11-09 by running the same script by hand, so the workflow's first run only tags this version. The version comes from the top `CHANGELOG.md` heading and must match `index.html`; on the latest merge, a placeholder, a mismatch, a missing bump or a version already used by another commit fails the run and tags nothing; an older merge with one of these is listed and skipped, so one bad merge can't block every later run. Re-running is safe. Its output prints on any console, including Windows (an arrow in it crashed the first local run). Closes #61.
- **Checks** (`tools/check_tag_versions.py`): the tagging script on throwaway repositories: normal history, re-runs, a later merge, dry run, the four failures, an older bad merge skipped, output on a Windows console, a tag already on another commit, and the push.

### Docs
- **Tags** (`CLAUDE.md` §9): how versions are tagged and what to do when the workflow fails; §3 and §8 list the new files and check.
- **Version tags ruleset** (`CLAUDE.md` §0, GitHub enforcement): records the owner's `Version tags` ruleset, which stops `v*` tags from being deleted or moved.

---

## [0.7.8] — 2026-11-08

### Importing bills
- **Imports run one at a time** (`UI.addBills` and `UI.loadSamples` in `js/ui.js`): each import, whether a `.json` file, bills saved from the PDF review page or the example bills, now waits for the one before it and starts from the bills that one saved. Before, a second import that finished while the first was still working out the account key or waiting on its "Replace it with the new one?" question was overwritten when the first one saved: its bills were lost. A second import now waits for the first one's question. An import still waiting when everything is deleted (here or in another tab) is dropped. Found in the review of #31.
- **Save on the PDF review page counts once** (`ImportView.save` in `js/views-import.js`): a second click while the first save runs is ignored, so a double click shows "Loaded 1 bill." instead of queueing the same bills again and ending on "You already added this bill."
- **Browsers without the question dialog** (`UI.ask`): browsers that lack `<dialog>` (Safari before 15.4, some in-app browsers) now ask with the browser's own OK / Cancel box, where OK replaces the bill. Before, they always kept the old bill without asking. A page with no question element at all still keeps the stored bill.

### Technical
- **Checks** (`tools/check_app.py`): two imports at once (the second waits for the first's question, both are kept); bills saved from the PDF review page, and the example bills, wait for an import's question too; an import queued behind a question is dropped when another tab clears everything; without `showModal` the confirm box asks and OK answers yes. These five fail on the previous version. Two more guard this version's own changes: a double click on the review page's Save saves once and says "Loaded 1 bill.", and with no `#ask` element the stored bill is kept without the confirm box.

---

## [0.7.7] — 2026-11-08

### Docs
- **Bug priority labels** — `CLAUDE.md` §0 (What every PR includes) and `.claude/skills/draft-pr/SKILL.md`: every bug PR and bug issue gets exactly one of `priority: high`, `priority: medium` or `priority: low`, defined by the effect on the user; Claude asks @gitluis when the level isn't clear.

---

## [0.7.6] — 2026-11-08

### Technical
- **No Claude attribution** (`.claude/settings.json`, new; `CLAUDE.md` §0 What every PR includes and §3): Claude Code no longer adds "Generated with Claude Code" / "Generated by Claude Code" to PR descriptions or the `Co-Authored-By` trailer to commits. The settings file sets `attribution.commit` and `attribution.pr` to empty, and `CLAUDE.md` says not to add them by hand. Before, every PR description ended with the line, and edits could add a second one. Session links are kept: the `Claude-Session` commit trailer and the PR session link stay on (`attribution.sessionUrl` left at its default), and links can still be added to comments where needed.

---

## [0.7.5] — 2026-11-08

### Docs
- **Draft PR titles carry no version** (`CLAUDE.md` §0 What every PR includes, Draft PRs and Syncing with `master`, `.github/pull_request_template.md`, `.claude/skills/draft-pr/SKILL.md`, `.claude/skills/review-qa/SKILL.md`): a draft's title is now the short title alone (e.g. `Home page`) instead of `vX.Y.Z: Home page`. The `vX.Y.Z` placeholder stays as the **Suggested version** at the end of the Summary, and as `X.Y.Z` in `CHANGELOG.md` and `index.html` on the branch. When @gitluis marks a draft ready for review, the version is put at the start of the title. `/draft-pr` opens drafts with the plain title; `/review-qa` stops on a PR whose title doesn't start with a real version, and asks for one if the PR is already marked ready. §0 Opening a PR says where a draft's placeholders are.
- **Open drafts retitled**: the 15 drafts open on 2026-11-08 with `vX.Y.Z:` in their titles (#32–#34, #41–#45, #47–#50, #54–#56) drop it, e.g. `vX.Y.Z: Costs page` → `Costs page`. Their descriptions keep `**Suggested version:** vX.Y.Z`.
- **"Found issues, not fixed yet"** (`.github/pull_request_template.md`, `CLAUDE.md` §0 PR layout and `/review-qa`, `.claude/skills/draft-pr/SKILL.md`, `.claude/skills/review-qa/SKILL.md`): the **Found, not fixed** subsection under What changed is renamed, and so is the table `/review-qa` reports in chat. Same content: problems noticed but left for a later PR, or "None". Open PRs keep their old heading until `/review-qa` next updates their description, which renames it in place rather than adding a second section.

---

## [0.7.4] — 2026-11-07

### Technical
- **Draw check follows each chart** (`tools/check_app.py`): three follow-ups from #25's second review.
  - A chart with nothing to paint (no axes shown, and every value empty, or 0 on a bar or slice, or a slice hidden from the legend, like a doughnut of zeros) may be blank, and isn't hovered. Before, it failed as *is blank*. A 0 on a line or point still paints, so a line of zeros must still draw.
  - "Stuck" now counts from the end Chart.js planned for the chart's own animation (start + duration, delay included): a chart gets 1.5 s past that, so a longer or staggered animation isn't failed. Looping animations don't count. This reads each element's running animations, its positions and its colours and borders, in place of `Chart.animator.running`, which also counted loops. Those are Chart.js internals, so the throwaway test chart must show a planned end while it animates: if a Chart.js upgrade renamed them, the run fails instead of passing every chart.
  - While it waits, the check looks every 100 ms instead of every frame, and reads a chart's pixels only once it has stopped animating. A failing chart took about 90 full canvas reads; now it takes at most 16.

---

## [0.7.3] — 2026-11-06

### Technical
- **Hovered bars get a thin black outline** (`js/ui.js`, `docs/VISUAL-DESIGN.md` §7): `ChartKit.applyDefaults` gives every bar on every chart a 1 px `--ink` border while hovered, so the hovered bar is easy to spot whatever its fill. It's a chart default, so pages added later get it without any code of their own. On an estimated bar it replaces the orange frame while hovered. The outline is drawn inside the bar, open at the axis, and nothing shifts.
- **Hover check** (`tools/check_app.py`): every hovered bar must be drawn with that outline, and every hatched bar must hover to a hatch at least 10% darker on average (option a, about 6%, would fail) (checked on every bar's hover style, not only the hovered one, which is seldom estimated).

### Home
- **Estimated bars darken on hover** (`js/ui.js`, `js/views-home.js`): hovering a plain bar in **Last 24 bills** turns it a shade darker, but an estimated bar stayed the same, because Chart.js can't darken a hatch pattern. Estimated bars now switch to a hover hatch (`ChartKit.hatch(true)`, made only when a bill is estimated): its background turns a new token, `--est-fill-hover` (`--est-line` at 30% over `--est-fill`, `index.html`, `docs/VISUAL-DESIGN.md` §5.1), clearly darker so the whole bar changes tone like a plain bar does, and its stripes take Chart.js's hover shade of `--est-line` so they keep their contrast. The look was chosen by @gitluis (option b) on 2026-11-08.

---

## [0.7.2] — 2026-11-06

### Technical
- **Hover check covers real charts with reduced motion, and skips empty bills** (`tools/check_app.py`): the reduced-motion pass loads the sample bills and draws and hovers every page's charts, not only a throwaway test chart (finding 4). `master`'s hover already moves to the nearest bill with a value; it now also skips a bar under 1 px tall (a bill of 0 kWh), which can't be hovered either. The test chart's middle bill is empty and its tooltip shows only over a bar (`intersect: true`, Chart.js's default), so a check that hovered the empty bill would fail (finding 9). Review findings 4 and 9 on #24; builds on the hover check from #24 and #25.

---

## [0.7.1] — 2026-11-06

### Shell
- **Wider page** — content width 1168 → 1400 px for the header, pages and footer (`--page` in `index.html`); cards get slightly more padding.
- **Compact header** (`index.html`, `js/ui.js`) — about 52 px tall instead of 68. The active tab's pill is as tall as the logo (30 px) while each tab keeps a 44 px hit area. Controls are 36 px with a mouse and 44 px on touch screens.
- **Tab icons** — every tab shows an icon and its name (house, light bulb, dial); the active tab collapses to its icon with its name as a tooltip. In the phone menu the active tab keeps its name.
- **More detail switch** — the Simple | Detailed control is now one on/off switch labelled **More detail** ("Más detalle"), off by default; the default view no longer has a name. Settings shows the same switch (`UI.levelSwitch` in `js/ui.js`).
- **Sample banner removed; data tag** — the header now says whose data is on screen with a quiet tag and a status dot: **Example bills** (amber) while the samples are loaded, **Your bills** (green, `--ok-dot`) once your own are. Hovering shows the count. Nothing loaded: no tag.
- **Add bills** — the button moves into the header with a plus icon and shows at all times. It is solid blue until your own bills are loaded, then reads **Add more bills** and is outlined.
- **"Example bills"** — the samples are called example bills in every visible text ("Try with example bills", "Load example bills", messages), and "uploading" becomes "adding" (`js/i18n/core.js`, `js/i18n/settings.js`).
- **Definitions button** — a book icon next to Settings replaces the round "?"; the panel is placed from the header's real height.
- **Language** — the header toggle is gone; Settings is the only place to change it. A first visit opens in Spanish when the browser's first language is Spanish and in English otherwise (`browserLang()` in `js/core.js`); a saved choice wins afterwards, and Clear everything returns to the browser's language.
- **Phone menu** — at 760 px and narrower the tabs and controls fold under a menu button. Esc closes it and returns focus to the menu button; the definitions panel moves with the header when the menu opens or closes (`UI.placePanel()`).
- **PDF import wording** — the PDF import from #30 keeps this PR's naming: *Add your bills (PDF or .json)* with *example bills* in its messages, including the toast when example and own bills are mixed.

### Charts
- **Highest month in amber** (Consumption) — the tallest bar of *kWh a day, by month* and its legend swatch use a new `--peak` token so it stands out; the Highest tile's figure stays ink.
- **More room** — Home's *Last 24 bills* and Consumption's *kWh a day, by month* are 380 px tall with wider bars; the 425-kWh bars are 44 px tall with more space between rows; Readings' timeline cells are 64 px tall with larger figures; the catch-up mini bars are 20 px tall. Legends are 14 px (`js/views-home.js`, `js/views-consumption.js`, `js/views-readings.js`, `index.html`).
- **"New rates" legend swatch** — redrawn as a dashed line with the shaded band beside it, matching the chart.

### Docs
- `docs/VISUAL-DESIGN.md` §2–§4, §7 and §9, `docs/DESIGN.md` and `docs/OPEN-QUESTIONS.md` (Q22, Q23) record the revised header, width, chart sizes and language rule.

### Technical
- `tools/check_app.py` — checks the tab icons, the phone menu, the data tag and Add bills button in each data state, the More detail switch (header and Settings), the Settings language control's styling and the first-visit language (es-PR, es-US, en-US, fr-FR).
- Text keys: `banner.*` and `shell.langSwitch` removed; `shell.example`, `shell.exampleTip` (one/other), `shell.yours`, `shell.yoursTip`, `shell.add`, `shell.addMore`, `shell.menu`, `shell.moreDetail`, `shell.moreDetailTip`, `set.level.text` added; `shell.level`, `shell.simple`, `shell.detailed`, `set.level.simpleText`, `set.level.detailedText` removed (`js/i18n/core.js`).

---

## [0.7.0] — 2026-11-06

### Readings
- **Readings page** (`js/views-readings.js`, `js/i18n/readings.js`, Readings CSS slot in `index.html`), following `docs/VISUAL-DESIGN.md` §8.3 and `docs/DESIGN.md` §5.3, in Simple and Detailed:
  - **Stat tiles**: estimated readings (N of M), what estimates cost, bills corrected, and the latest reading. The latest-reading tile turns warn with "send a reading before <due date>" when the latest bill is estimated. Detailed: the same facts as sentences, plus an ok or warn line on the latest reading.
  - **Timeline**: one cell per bill with its kWh a day. Actual cells are plain; estimated cells are hatched; corrected bills get a dashed violet outline and a label. A curved "caught up" arrow joins each estimate to the next real reading. Cells flex to the card's width and scroll sideways on phones; arrows are placed from the measured cells and redrawn on resize.
  - **What happened**:
    - One card per estimate → catch-up pair, with mini bars (estimate hatched, catch-up solid, a dashed "usual" marker = mean of the 6 bills before), a "×N usual" chip and a cost chip. The cost uses the single even-daily-split method (`docs/DESIGN.md` §6): $0.00 and $2.42 in the samples.
    - One card per corrected bill: old → new amount, what changed (rate by rate) and the credit or extra charge. The reason is shown as printed, in the bill's language.
    - Detailed adds the story, why the cost arose (a pricier step vs higher rates on the later bill) and a method note.
    - An estimated latest bill that hasn't caught up yet is noted as pending.
  - **If a bill looks wrong**: send a reading (Mi LUMA, phone), object before the due date (Ley 57-2014), outside help (NEPR, OIPC). Everything comes from `js/profile-luma.js`, with full wording in Detailed.
  - **Show all readings**: every bill with its reading chip, including the printed marker letter, days, kWh, kWh a day and a note (caught up in…, catch-up after…, corrected on…).
  - **Edge cases** (review fixes): a latest bill whose reading type couldn't be read gets a neutral line in Detailed instead of "real reading"; estimates that saved money overall say "saved you" (Detailed sentence, Simple tile note); an estimate followed by another estimate or an unknown reading is noted as such, not as "no real reading since"; a correction with no net change reads "No change"; missing figures show "—" instead of ×0.00 or broken mini bars; the timeline legend lists *Unknown* when such bills exist; arrows are redrawn at most once per frame on resize.

---

## [0.6.0] — 2026-11-06

### Consumption
- **Consumption page** (`js/views-consumption.js`, `js/i18n/consumption.js`, Consumption CSS slot in `index.html`), following `docs/VISUAL-DESIGN.md` §8.2 and `docs/DESIGN.md` §5.2, in Simple and Detailed:
  - **Header**: date range, bill count and a trend chip (rising / steady / falling over the last 12 bills, from kWh a day with estimate → catch-up pairs smoothed). Detailed: the average and trend as sentences (the trend as the change from the fitted start of the window to its end), plus why per-day comparisons are fairer.
  - **Stat tiles**: average a month, average a day, highest and lowest (kWh a day, leaving out estimate/catch-up pairs). Detailed adds a trend tile and a note on what was left out.
  - **kWh a day, by month**: one bar per calendar month (the bill named for it), averaged across years. An estimate and its catch-up are spread evenly over both. The peak month is darker, the AC season (Jun–Oct) is shaded, and each bar shows its value. A dashed benchmark line carries a labelled backing.
  - **First <threshold> kWh vs the rest**: one stacked bar per rate period on a shared scale, with the tier premium ("+0.62¢ above 425 · ≈ $5.47/mo") "Same price for every kWh", or "No bill went above 425 kWh" when no bill in that period reached tier 2 (so its tier-2 rate is unknown). The threshold and rates are read from the bills. Detailed: one card per rate period with a kWh / cost / price table and a sentence, plus a note that riders are flat per kWh.
  - **Show year over year**: each bill vs the bill a year earlier, with chips for estimated, catch-up or corrected bills. Detailed adds kWh a day and compares per day.
- **Benchmark** (`reference/household-kwh.js`, Q21): a typical Puerto Rico home, ≈460 kWh a month (≈15.1 kWh a day): EIA's residential sales ÷ residential customers for 2023 and 2024, averaged (owner, 2026-11-06; replaces NEPR's 800-kWh reference home). Labelled "Typical PR home (EIA)", with its caveats in the Detailed note and links to both EIA tables (sales and customer counts); the years shown come from the reference row.

### Docs
- `docs/OPEN-QUESTIONS.md` Q21 decided (EIA 2023–24 average); `docs/DESIGN.md` §5.2 benchmark wording; `CLAUDE.md` §3 and §7 now say `reference/*` (JS files, so `file://` works).

---

## [0.5.0] — 2026-11-06

### Import
- **PDF import** (Q1): "Add your bills (PDF or .json)" on the empty state, the sample banner and Settings now takes the PDF of a bill (several at once, or dropped anywhere on the page). Each PDF is read on this device and shown on a **review page** (`#/import`, `js/views-import.js`, `js/i18n/import.js`, Import CSS slot in `index.html`) with every figure pre-filled and editable: period and reading, meter readings, reading type, one row per charge line (add or remove a line), "Cargos corrientes", balance. The page says whether the lines add up to the cent, lists what the parser couldn't find in plain words, and saves nothing until **Save**. Simple shows the fields; Detailed adds where on the paper bill to check each section. A scan, a password-protected file or a PDF with no charge lines gets a message instead of a bill.
- **Text extraction** (`js/pdf-text.js`): pdf.js 3.11.174 from jsDelivr, pinned with SRI, loaded only when a PDF is chosen; text items are rebuilt into lines by position. The worker is fetched from the CDN with its own pinned SRI hash and run from a blob URL, so both files are checked before they run; pdf.js falls back to the main thread when a worker can't start.
- **LUMA parser** (`js/parser-luma.js`, pure, runs in Node): keyed on the labels in `docs/BILL-FORMATS.md` (now in `js/profile-luma.js`): "Cargo por Cliente", the two "Cargo por Consumo" tiers, every "Cláusula …" line as `kWh × rate = amount` (unknown clauses kept as `OTHER`), "Cargos corrientes", the "Consumo kWh Días" meter row with its `L`/`E` marker (any other letter → unknown, never guessed), balance lines, the period line or the reading dates, the account number (handed to `Fingerprint.intake` once and never stored, Q24), tariff, cycle, the page-1 comparison, and the cancelled/rebilled pages of a corrected bill into `adjustments[]`. A minus sign counts only when it touches the amount ("Label - $4.00" is a dash, "$5.00 -$3.00" two columns); the account number is the digit run right after "Número de cuenta", so a date in the next column never joins it; with a "Detalle de los cargos corrientes" heading only the charge lines after it are this period's; a charge line is never taken for the meter row. Month/day order is decided per bill (a day above 12, else the order that makes the dates consistent, else US style). Format follows the issue date (F1/F2). Anything missing becomes a `parse:<field>` warning; nothing is silently fixed.
- **Shared add path** (`js/ui.js`): `UI.importFiles` routes PDFs and `.json` files; `UI.addBills` is the one way in for both, with v0.4.6's rules: reconciliation recorded, identifying fields dropped, one account by account key, a bill already here skipped, a changed bill replaced only if you say so. Saving from the review page shows the same message as a `.json` import ("Loaded 2 bills. 1 was already here.").
- **Review page and duplicates**: a card whose period you already have says so before you save: "You already added this bill. It will be skipped." when nothing differs, or "Differs from the bill you already have for this period. You'll be asked before it's replaced." when it does.
- **Checked on real bills** (`js/parser-luma.js`, `js/profile-luma.js`, `docs/BILL-FORMATS.md`): one F1 and three F2 bills of the owner's (the F1 bill needed no change), read on this device and never committed, showed where the assumed layout differed. The issue date is "Fecha de expedición de esta factura" on the period line; the total is "Cantidad Total Adeudada"; the previous amount is "Cantidad adeudada del periodo anterior" (the "Balance" line is already net of payments); the meter row puts the marker after the current reading and the previous reading after its date, with decimals; the period runs from the previous reading date to the current one and "Días" counts the days between them, so consecutive bills share a date (the parser's reading-date fallback and the review page's day count follow this); page 2's prose mentions "contadores" before the real meter heading; "Ciclo de facturación". All three now parse with no warnings and add up to the cent.
- **Editing on the review page**: an edit keeps the focus where it went (Tab or a click on the next field or on Save) and drops the warnings it answers. Save names what's missing: the period dates, or the kWh and "Cargos corrientes". **Clear everything** also drops bills read but not yet saved. A `.json` file's result chosen together with PDFs is no longer hidden when the PDFs are read.

### Technical
- **Checks**: new `tools/check_parser.js` renders every sample as text in the profile's line layout and parses it back (all 24 round-trip in three date styles; the corrected bill, an unknown clause, a missing "Cargos corrientes", merged columns, stacked dates, unsigned payments, both markers, privacy). `tools/check_app.py` adds `--pdfjs DIR` for offline runs, checks the review page in both languages and levels, and pushes a throwaway text PDF through the real flow (picker → pdf.js → parser → review → Save → Home → reload), plus a non-bill PDF. It also searches storage for the PDF's invented account number, name, address and meter number, checks the saved bill has an account key, and adds the same PDF again (the card says it is already here; Save skips it). `check_parser.js` also checks signs next to amounts, the account digit run, charge lines before the current-charges heading and the meter row, and renders a sample in LUMA's real F2 layout (figures from the sample).

### Docs
- `docs/BILL-FORMATS.md`: what the parser assumes about the layout; the LUMA layout section rewritten from the text layer of real F2 bills (labels, meter table columns, period convention, page-4 text order); a new "Layout differences recorded" table, one row per assumption a real bill corrected, with where the code changed. `docs/DESIGN.md` §4 and §10 and `samples/README.md`: LUMA's period convention, and a note that the samples still use the older one. `docs/DESIGN.md` §3.2 and `docs/OPEN-QUESTIONS.md`: PDF import is in; `history13` waits for the page-4 layout. `CLAUDE.md`: pdf.js in the stack table, the new files and checks. `docs/BILL-FORMATS.md`: the account number is read only for the account key; the address, name and meter number are not read into the model.

---

## [0.4.10] — 2026-11-07

### Docs
- **`/review-qa` skill** (`.claude/skills/review-qa/SKILL.md`, `CLAUDE.md` §0 Skills and §3): `/review-qa <PR>` reviews, tests and merges one ready PR. It syncs with `master`, runs one `/code-review` round and fixes what the PR's own changes got wrong, lists the rest under Found, not fixed, updates the description and re-runs the automated checks. Then it follows every Manual QA step with sample bills only, ticks the checklist, and merges with a merge commit, or holds and says why. It stops on a PR number or link with no PR behind it, on drafts and on closed or merged PRs, retargets a stacked PR to `master` once its base has merged, and Claude never starts it on its own. Only the fixes for this PR's own findings are committed: `--fix`'s edits for deferred findings and false positives are undone first. It doesn't merge if anyone else pushed to the branch during the run. QA failures are described in text in the PR comment; their screenshots stay in the Claude Code session, which the comment links.
  - **Same arguments as `/code-review`**: an effort level (`low` through `max`, or `ultra`; `medium` by default), flags such as `--max-findings`, and a target. A PR number, link or branch picks the PR, and a bare number is always a PR number, never a short commit SHA; a PR number followed by a commit, range or path narrows the review to that part (a range is read against the PR's head before the sync, so the sync doesn't widen it) while the rest of the run still covers the whole PR; a target with no open PR is reviewed only.
  - **`--no-merge`** (its own flag, not passed to `/code-review`): runs every step except the merge and reports whether the PR is ready, so @gitluis approves and merges himself.
- **`/draft-pr` skill** (`.claude/skills/draft-pr/SKILL.md`, `CLAUDE.md` §0 Opening a PR and Skills, §3): `/draft-pr [branch] [short title]` opens one draft PR from a branch, the current one by default. It stops on `master`, a branch that already has a PR, an unapproved stack, a bundled bug fix or an already-pushed random branch name. Otherwise it brings the branch up to date, sets the draft version placeholders, runs the automated checks, fills the PR template (UI screenshots stay in the session and are described in text, now also in `CLAUDE.md` §0 PR layout), opens the draft against `master` with labels, and asks before any milestone. Typing it is @gitluis's go to open that one draft.
- **Where the skills work** (`CLAUDE.md` §0 Skills): in Claude Code sessions in this repository (terminal, desktop or web). A claude.ai Project's cloud thread doesn't read a repository's skills.
- **`/review-qa` is an approval to merge** (`CLAUDE.md` §0 Syncing with `master` and Approval before merging), unless `--no-merge` is given: it is recorded in a PR comment like a chat approval, and it covers the commits Claude adds during that run (syncs, renumbering, review fixes) as long as every check passes. Before, any new commit after an approval needed a fresh one, so a review run could never merge.
- **Claude may tick checklist items it can test** (`CLAUDE.md` §0 PR layout and Approval before merging, `.github/pull_request_template.md`): an item is ticked only after a passing test, with how it was checked. One that fails or can't be tested stays for @gitluis, and the merge waits. Before, the checklist held decisions only @gitluis could make.

---

## [0.4.9] — 2026-11-07

### Docs
- **Every new PR is a draft** (`CLAUDE.md` §0 Opening a PR and Draft PRs, `.github/pull_request_template.md`): new PRs are opened as drafts with the `X.Y.Z` placeholder, no exceptions unless @gitluis explicitly says to open one ready for review, and they are marked ready only when he says so.
- **Draft PRs get no version until ready for review** (`CLAUDE.md` §0 Draft PRs and §9, `.github/pull_request_template.md`): a draft's title stays `vX.Y.Z: Short title` and its Suggested version `vX.Y.Z`, written literally, with `[X.Y.Z]` in `CHANGELOG.md` and `X.Y.Z` in `index.html` on its branch. When it is marked ready for review, it takes the next version after `master`'s, skipping numbers other open, non-draft PRs use, and the title, description, CHANGELOG date and every §9 spot are updated in a new commit. A draft's version check is marked Skipped, and a sync keeps a draft's placeholders. The version check and the sync's renumbering skip numbers other open, non-draft PRs use too. Before, every PR picked its number when opened, so drafts held numbers for weeks.
- **"Checklist before merge"** (`CLAUDE.md` §0, `.github/pull_request_template.md`): the last PR section is renamed from "Check before merging".

---

## [0.4.8] — 2026-11-07

### Settings
- **No source code link in About** (`js/views-settings.js`, `js/i18n/settings.js`): Settings → About linked "Source code (MIT licence)" to `github.com/gitluis/energiapr`. Since the repository went private (2026-11-06), anyone without access who clicks it gets GitHub's 404 page. About now shows the version and the non-affiliation note only, and the unused `set.about.source` strings (English and Spanish) are removed. The licence is still stated in `README.md` and `LICENSE`.

---

## [0.4.7] — 2026-11-07

### Settings
- **Clear everything works with another tab open** (`js/db.js`, `js/views-settings.js`, `js/init.js`, `js/i18n/settings.js`): with EnergíaPR open in a second tab, Clear everything said everything was deleted, but the database stayed: the other tab kept it open, which blocks the delete, and the delete was reported as done anyway. The other tab kept showing the bills, and a reload of the first tab stayed blank until the other tab closed. Now:
  - Every tab closes its connection to the database when another tab deletes it, so the delete goes through. That tab then shows the cleared state (no bills, English, Simple) with "Everything was deleted from this browser in another EnergíaPR tab", so it can't save the old bills back.
  - "Everything was deleted" shows only once the database is gone. A tab that doesn't let go (one still running an EnergíaPR from before this version) blocks the delete: Settings then says to close the other EnergíaPR tabs and windows, keeps showing the bills (they are still stored), and finishes as soon as that tab closes. If the delete fails, it says so instead.
  - While the delete waits, **Load sample bills**, **Import** and **Clear everything** are disabled in Settings, and loading or importing bills from anywhere else (the sample banner's **Add your bills**) says to close the other tabs instead (`js/ui.js`). So no bills are saved after the delete or a second delete started. The notice saying to close the other tabs is announced by screen readers (`role="status"`), not only the toast.
  - The tab that started Clear everything no longer treats its own delete as coming from another tab, when a save was still connecting to the database as it started.
  - **A question left open doesn't bring the bills back** (`js/ui.js`, `js/views-settings.js`, review fix after #31): when everything is deleted, here or in another tab, an open "Replace it with the new one?" question closes, and a load or import that started before the delete no longer saves. Before, answering the question afterwards saved the old bills again.
  - The `utility-bills.*` localStorage keys are removed again once the database is gone, in case another tab saved a setting while the delete waited.
  - No change to what is stored: bills and settings already saved are kept.

### Technical
- **Clear everything check** (`tools/check_app.py`): in one tab, Clear everything must delete `utility_bills_db` and every `utility-bills.*` localStorage key, and a reload must finish loading with 0 bills and an empty database. The same with a second tab open, which must also show the cleared state. With a connection that won't let go (as an older EnergíaPR would), the first tab must say to close the other tabs, not report the delete as done or show the cleared state, must also disable Load sample bills, Import and Clear everything and not save bills loaded meanwhile, then finish once that connection closes. New: with the changed-bill question open in a second tab, Clear everything closes it, the import doesn't save, and a reload has 0 bills (fails before the fix).

---

## [0.4.6] — 2026-11-06

### Importing bills
- **A bill you already added is recognised** (`js/fingerprint.js`, `UI.importText` in `js/ui.js`). Every bill gets a **bill fingerprint** (utility profile + account key + period start + period end) and a **content fingerprint** (kWh, this period's charges, reading type), both SHA-256.
  - Same bill, same content: skipped, and the message says so ("Loaded 3 bills. 1 was already here.", or "You already added this bill.").
  - Same bill, different content (a corrected or reissued bill): one question per import, "Your October 2026 bill has changed since you added it. Replace it with the new one?", with **Replace** and **Keep what I have**. Esc keeps what is stored. Before, a bill for a period already loaded replaced it without asking.
  - A bill that starts on the same day as a stored one but ends on another day counts as that bill reissued, not as a second bill for the month.
- **Sample bills no longer mix with your own**: importing the sample file while your own bills are loaded, or a file that mixes sample bills with your own, is turned away with a message. Importing a sample file on top of the samples now merges and reports duplicates instead of reloading them.
- **An import that changes nothing doesn't rewrite storage**: when every bill was already here, or you keep what is stored, the bills are not saved again (review fix).
- **New question dialog** (`UI.ask`, `<dialog id="ask">` and `.ask` styles in `index.html`): one question, two answers, Esc = the safe answer.

### Privacy
- **Nothing that identifies you is stored any more** (Q24, replacing Q14). The last 4 digits of the account, the service-address hash, the meter number and the source file name are gone from the bill model. `Fingerprint.intake` keeps only a whitelist of account and meter fields and drops names and addresses.
- **Account key instead of account digits**: the full account number is read in memory, turned into a key with PBKDF2-SHA-256 (200,000 iterations, Web Crypto) and a random salt created in this browser, then discarded. The key is a pseudonym, not anonymous data, so the key, the salt and the fingerprints never leave the browser: **exports leave them out** (`Fingerprint.forExport`), and Clear everything deletes them.
- **One account per workspace** now compares account keys. The "different account" message no longer shows any digits.
- **Settings → Privacy** and the import note say what is and isn't kept, in both languages.

### Saved data
- **Migrated on the next visit** (`js/init.js`): bills saved by an earlier version lose their last-4, address hash, meter number and file name, gain fingerprints and are saved back. No bill is lost and nothing needs re-importing.
- **New stored value**: the salt (`meta.salt` in IndexedDB, `utility-bills.salt` in localStorage), created the first time a bill with an account number is imported. Clear everything removes it (`DB.clearAll`, `SettingsView.clearAll`).

### Technical
- **`js/fingerprint.js`** (new, loaded after `calc.js`): `sha256`, `accountKey`, `billId`, `content`, `intake`, `stamp`, `classify`, `forExport`, `needsIntake`. No DOM and no State, so it runs in Node. The SHA-256 is plain JavaScript so fingerprints are synchronous and work without Web Crypto; it only hashes values that aren't secret and is checked against Node's crypto.
- **`js/db.js`**: `load()` returns the salt and `save(bills, source, salt)` stores it. `State.salt` in `js/core.js`.
- **Samples** (`tools/make_samples.py`, `samples/`): regenerated without `account.numberLast4`, `account.serviceAddressHash`, `meter.number` and `source.file`; `parserVersion` is now `sample-1.3`. No figure changed.
- **Checks**: new `tools/check_fingerprint.js` (36 checks). `tools/check_app.py` gains the import flow: duplicates, a changed bill kept and replaced, Esc, a second account, samples kept apart (a file that mixes both included), storage and exports searched for identifying values, a reload, Clear everything, bills from an earlier version and a migration that fails, and the question dialog with a question already open or without `showModal`.

### Docs
- **`docs/DESIGN.md`** §3.3 (duplicates, accounts, redaction) and §4 (bill model: `account.key`, `fingerprint`; no file name, last-4, address hash or meter number). **`docs/OPEN-QUESTIONS.md`**: Q24 recorded, Q14 marked revised. **`CLAUDE.md`** §3, §4, §6, §8. **`README.md`**: the privacy line.

---

## [0.4.5] — 2026-11-06

### Docs
- **Private repository on GitHub Pro** (`CLAUDE.md` §0, §2, §7; `docs/DESIGN.md` §2; `docs/OPEN-QUESTIONS.md`; `README.md`): the repository is now private on the owner's GitHub Pro plan. §0 no longer says it is public; Pro keeps the `master` ruleset enforced on the private repository. Hosting stays GitHub Pages from `master`, to be switched on by the owner (it isn't yet): that site will be public even though the repository is private and will serve every file on `master`, which is fine because bills never leave the browser. Until then the app runs from `index.html` locally, and `README.md` no longer points to a Pages site. The no-real-figures rule (§7) keeps its strictness: once Pages is on every file on `master` is published, history is permanent, and the repository may be shared or made public later. New dated decision in `docs/OPEN-QUESTIONS.md`; Q9 and Q10 stand, and Q10 now says the repository is private, pointing to the new decision.

---

## [0.4.4] — 2026-11-06

### Docs
- **No random branch names** (`CLAUDE.md` §0, "Branch names"): a branch is always named to the convention (`feat-…`, `fix-…`, `docs-…`), never an auto-generated or random name such as a Claude Code session's `claude/<adjective>-<name>-<id>` working branch. The branch is created or renamed before the first push, a PR is never opened from a randomly named branch, and if one slips through, @gitluis is told before anything else is done on it. Added after #30 was opened from such a branch; #30 predates the rule and is named in it as known to @gitluis, so work on it doesn't stop.

---

## [0.4.3] — 2026-11-05

### Workflow
- **Versioning rules** (`CLAUDE.md` §9): the bump follows the biggest change in the PR. **Patch (Z)** for bug fixes, documentation and other minor changes, including refactors that touch less than 70% of the code. **Minor (Y)** for new features, or a change to how the app stores data in the browser that migrates or clears data already saved, resetting Z. **Major (X)** for major changes, meaning a refactor of at least 70% of the code, a redesign or a shift in the app's idea, resetting Y and Z. Replaces "major for architectural changes".
- **How the 70% is measured** (`CLAUDE.md` §9): lines changed or deleted in `index.html` and `js/` (the second column of `git diff --numstat origin/master...HEAD`, right after `git fetch origin master` so a stale local `master` can't skew it), divided by those files' lines on `master`. It can't go over 100%, and new lines alone don't count. Docs, samples, `reference/`, `fuel-prices/` and `tools/` don't count.
- **Before 1.0.0** (`CLAUDE.md` §9, `docs/OPEN-QUESTIONS.md` Q11): 1.0.0 stays reserved for the first usable release; until then a major change bumps the minor version.
- **Shorter stacked note** (`CLAUDE.md` §0, `.github/pull_request_template.md`): just `> **Stacked on #NN**`, since the merge order line above it already shows the chain. The approval to stack is still required and is no longer quoted in the note; an approval given in chat is recorded in a PR comment instead, as for a chat approval to merge.

### Docs
- **Current version** (`CLAUDE.md`): drops "Consumption and Readings land next, stacked on this branch (#7, #8)", which no longer matched the merge order.

---

## [0.4.2] — 2026-11-05

### Technical
- **Chart draw check** (`tools/check_app.py`): every chart on every page, at desktop and phone width, must actually draw: something on its canvas, and no animation still going after 1.5 s (bar heights, point positions, pie slice angles). A canvas that isn't on screen is skipped, but a page whose charts are all hidden fails; one no longer on the page fails, and a chart that can't be checked is reported without stopping the run. After the hover check, a second throwaway chart must draw too. Both test charts must be on screen and checked, so this can't pass without testing anything; they're built with `new Chart`, not `UI.chart`, so no page render can destroy them, and removing them leaves the page's own charts alone. This covers the other symptom of the v0.4.1 bug, which the hover check doesn't look at: after a hover, the next chart drawn (switching Simple/Detailed, language or page) stayed blank until the page was reloaded.
- **Hover check** (`tools/check_app.py`): hovers the middle bar, point or doughnut slice (a slice at its middle, not the chart's centre), or the nearest one with a value: over a gap, the tooltip either doesn't show or shows with no rows. A tooltip with no rows now fails too. A chart on screen that can't be hovered (no chart on the canvas, no bars or points with a value) now fails instead of passing silently, and the message says why. A chart that already failed the draw check isn't hovered, so each problem is reported once.
- **Steps that fail are reported** (`tools/check_app.py`): loading the samples (up to 20 s: 10 s for the button, then 10 s for the bills), boot in the reduced-motion run (10 s), and a test chart that can't be built are reported as failures instead of ending the run with a traceback.

---

## [0.4.1] — 2026-11-05

### Technical
- **Chart tooltips show on hover again** (`js/ui.js`): `ChartKit.applyDefaults` replaced Chart.js's whole animation settings with `{ duration: 300 }`, which dropped the setting that tells Chart.js a value is a colour. Hovering a bar starts a colour fade, which threw (`this._fn is not a function`) and froze every animation on the page, so the tooltip stuck almost invisible. Only the duration is changed now; reduced motion still turns animations off.
- **Tooltip order and swatches** (`js/ui.js`): every chart's tooltip lists bars before lines, then in dataset order, so on Home the hovered bar comes first. Each row's swatch is a solid square in the colour the series shows on the chart: a line's stroke (dash included), or its fill when it has no visible stroke, like a shaded band; a bar's fill (hatch included) and border; a pie slice's fill, without its white separator. See-through colours are flattened onto the chart's background. A colour too dark to see on the dark tooltip (contrast under 1.6:1, like Home's ink price line or `--ink-2`) gets a white square instead, so it doesn't vanish. Before, lines showed an outlined box, and Chart.js left a thin white ring inside every swatch. A 3 px border in the swatch's own colour now covers it; a bar with a border of its own, like an estimated bar, keeps that border, as in the legend.
- **Hover check** (`tools/check_app.py`): on desktop, hovers the middle bar of every chart on every page and of a throwaway test chart, with and without reduced motion. Fails if the tooltip doesn't fully show, doesn't list the bar first, or has a swatch with a white ring, in the tooltip's own colour, or shared by series of different colours (the test chart has two lines of different colours). A swatch-rules check builds throwaway pie, band and line charts to check the rules above for kinds of series no page draws yet.

---

## [0.4.0] — 2026-11-03

### Home
- **Home page** (`js/views-home.js`, `js/i18n/home.js`, Home CSS slot in `index.html`), following `docs/VISUAL-DESIGN.md` §8.1 and `docs/DESIGN.md` §5.1, in Simple and Detailed:
  - **Latest bill**:
    - Simple: kWh as the large figure, plus kWh a day and the all-in ¢ per kWh, with chips vs the previous bill and vs the same month last year. When the previous bill was estimated, its chip turns warn and links to Readings (once that page exists).
    - Detailed: the same facts as sentences. "This one includes whatever that estimate missed" only when the latest bill is an actual reading.
    - Comparisons come from the loaded bills (a corrected month counts with its rebilled kWh); there is no % against a bill with no kWh, and a bill with no kWh shows "—" for its ¢ per kWh instead of 0.
  - **Total-due card**: due date and amount. Then either "Nothing carried over", a carried balance (warn) together with this period's charges and where to ask the utility for a payment plan (its customer line from `js/profile-luma.js`, as a phone link), or a credit. A carried balance never enters an average. A bill with no balance shows this period's charges, still with its due date.
  - **Flags**, shown only when true, in the `docs/VISUAL-DESIGN.md` §8.1 order: latest bill estimated (send a reading before the due date), N of M bills estimated, missing bills, fuel share when fuel is the single biggest line, and new rates for the latest rate change only (% for the same kWh leaving out fuel and purchased power, with the all-in % in Detailed).
  - **Last 24 bills** chart: kWh bars with estimated bills hatched and corrected bills outlined; the all-in ¢/kWh line with a halo and a labelled endpoint; the rate-change line and band. Detailed adds a subtitle and two notes ("What is a kWh?", "Why the shaded area?", which names every rate change on the chart). A bill with no kWh leaves a gap in the price line.
  - **Show all bills**: every bill, newest first, with its reading status and a "Doesn't add up" chip on any bill that fails reconciliation (not on other warnings).

### Technical
- **Formatting** (`js/core.js`): `Fmt.num`, `Fmt.pct` and `Fmt.cents` show "—" for a missing value (null, or a division by zero) instead of a made-up 0, ∞ or NaN. New `Fmt.dir(v)` holds the up/down/same rule that `Fmt.delta`'s arrow and Home's sentences share.
- **Calculations** (`js/calc.js`): `Calc.comparisons` gives no % change (null) against a bill with no kWh. New `Calc.failsReconcile(warnings)` tells reconciliation failures from other warnings. Both checked in `tools/check_calc.js`.

### Docs
- **`docs/DESIGN.md` §5.1**: comparisons come from the loaded bills, falling back to the printed comparison; a carried balance points to the utility's customer line for a payment plan; the new-rates flag shows only the latest change.

---

## [0.3.0] — 2026-11-03

### Settings
- **Settings page** (`js/views-settings.js`, `js/i18n/settings.js`, Settings CSS slot in `index.html`), opened from the header gear (`docs/DESIGN.md` §5.7). Built from the existing visual system without a mockup (Q20):
  - **Language**: English / Español, the same setting as the header toggle.
  - **Detail level**: Simple / Detailed, the same setting as the header switch, with a one-line description of the current level.
  - **Your data**:
    - what is loaded (sample or your own, with its range);
    - load the sample bills, or import a file (an EnergíaPR export or a bill list);
    - **Export** to `utility-bills-export-YYYY-MM-DD.json` (marked `format: 'utility-bills'`, generic names per `CLAUDE.md` §6), git-ignored and re-importable;
    - **Clear everything** behind an inline confirmation. It deletes the IndexedDB database and every `utility-bills.*` localStorage key, resets the language and level to their defaults, and clears in-memory state.
  - **Privacy** note (nothing leaves the browser; account last-4 only) and **About** (version, source link, not-affiliated line).
  - Theme is left out until a dark palette exists (Q19). Fuel-data version comes with the Fuel Check.

### Docs
- `docs/OPEN-QUESTIONS.md` Q20: Settings was built from the existing system; its look is approved in its PR.

---

## [0.2.0] — 2026-11-03

### Technical
- **App foundation** (`index.html`, `js/`): everything the pages share, so each page can land as its own independent PR.
  - **Shell** (`index.html`): every colour, type and shape token from `docs/VISUAL-DESIGN.md` §5 as CSS variables (light only, Q19); header with logo, tabs, **Simple | Detailed** switch, **?** button, language toggle and Settings gear; sample banner; footer with version and privacy line. One marked CSS slot and one script slot per page.
  - **Self-hosted fonts** (`fonts/`): Atkinson Hyperlegible Next and Mono, latin subset, variable weight, with their OFL licences. Taken from the Fontsource packages (v5.3.0); nothing is loaded from Google.
  - **Charts**: Chart.js 4.6.1 from jsDelivr, pinned with SRI. In-repo plugins (`ChartKit`) draw the rate-period line and band, column bands (AC season), dashed corrected outlines, end-of-line labels, bar values and a reference line. Also: the estimated hatch pattern and month ticks with the year under each January.
  - **Components** (`js/ui.js`): stat tile, chip, flag, chart card with legend, expander, table, status chip, toast, empty state.
  - **Definitions panel**: the 17 terms of `docs/VISUAL-DESIGN.md` §3 in both languages, with the reading markers and the regulator and consumer advocate taken from the profile (`js/profile-luma.js`). Closes with × or Esc.
  - **i18n** (`js/core.js`, `js/i18n/core.js`): `t()`, `tHtml()` (escapes, then `**bold**`), `tl()` for per-level copy, plurals via `Intl.PluralRules`, missing keys recorded for the checks. English default; the choice is persisted.
  - **Data in**: "Try with sample bills" and JSON import (a bill array or an app export). Imports are checked for shape, reconciled to the cent (mismatches are recorded as `warnings`, never fixed), replace the samples, dedupe by bill id, and refuse a second account number (Q7).
  - **Storage** (`js/db.js`): IndexedDB `utility_bills_db` with a `localStorage` mirror under `utility-bills.*` keys; `DB.clearAll()` wipes both, for Settings → Clear everything. Storage names are generic, not the app's name, so a future rename never strands saved data (`CLAUDE.md` §6).
  - **Calculations** (`js/calc.js`, pure, runs in Node):
    - corrected bills replace the original (never added);
    - rate periods and the tier threshold, both read from the bills;
    - pricing at a bill's own rates;
    - rate-change % with and without fuel and purchased power;
    - every estimate → catch-up pair, with its factor and estimation cost;
    - smoothed kWh a day, trend, KPIs, seasonality, year over year and tier split per rate period;
    - fuel share, gaps, comparisons with a fallback to the bill's printed ones, and total owed.
- **Checks** (`tools/`):
  - `check_calc.js` (Node) tests the calculations against the samples and every sample figure the docs quote: +4.8% / +0.3%, 1.75× / 1.36×, $0.00 / $2.42, 0.62¢ ≈ $5.47 a month, ↑ 55% / ↑ 26%.
  - `check_app.py` (Playwright) loads the samples and opens every page in both languages and both levels, at desktop and phone width. It fails on console errors, missing translations, raw placeholders, NaN or sideways page scroll.
- **Dropped Day.js** (owner, 2026-11-03).

### Docs
- **Workflow** (`docs/OPEN-QUESTIONS.md`): one independent PR per feature replaces the single combined PR. Day.js is dropped, PDF import is deferred, light theme only for now (Q19), and the benchmark goes into the Consumption PR (Q21).
- **Generic storage names** (`CLAUDE.md` §6, `.gitignore`): the naming rule for the database, localStorage keys and export files; the `.gitignore` safety net matches the new export and backup names.
- **Architect context** (`CLAUDE.md`): the stack now lists Chart.js 4.6.1 + SRI, `Intl` dates and i18n in JS files (so `file://` works); the structure adds the profile, the i18n folder and the new checks; documents the load order, the page slots and the commands to run before a PR.

---

## [0.1.10] — 2026-11-05

### Workflow
- **New PR layout** (`CLAUDE.md` §0, drafts included): Summary (ending with the suggested version), Root cause (bug fixes), What changed (Files, Behavior, Trade-offs, Found, not fixed), Testing (Automated checks, Not verified, How to reproduce the bug, Manual QA steps) and Check before merging. Sections are `##` headings with `###` subsections, with no `---` separators and no collapsed `<details>` blocks. Merge order (when it matters) and the stacked note (when stacked) go before the Summary. Replaces the 0.1.8 layout.
- **Test results in the description**: Automated checks opens with the environment, short SHA and passed/total, then a Check / Result / Notes table, replaced in place on each new run. Every PR checks that its version matches `CHANGELOG.md` and `CLAUDE.md` and is next after `master`. The separate `## Test results` comment is dropped.
- **Behavior notes**: UI PRs include before/after screenshots (Simple and Detailed, both languages); PRs that change what the app stores in the browser say what happens to data already saved.
- **PR template** `.github/pull_request_template.md`, so GitHub pre-fills the layout.
- **Owner named as @gitluis** throughout `CLAUDE.md`.

---

## [0.1.9] — 2026-11-04

### Workflow
- **PR title format** (`CLAUDE.md` §0): every PR title is `vX.Y.Z: Short title`, version first (e.g. `v0.4.0: Home page`). Stacking notes go at the top of the description, not in the title. When a PR is renumbered on sync, the version at the start of its title is updated with the rest.

---

## [0.1.8] — 2026-11-04

### Workflow
- **PR layout** (`CLAUDE.md` §0, drafts included): the description keeps only why the change exists and what changed — Summary, Cause (bug fixes), What changed, Other context, Not verified, a one-line **Tested:** status linking to the latest results comment, then How to reproduce the bug (bug fixes) and How to test (step by step) as collapsed `<details>` sections, and Please check before merging last. Test results move out of the description into one `## Test results` PR comment per run; old results comments aren't edited. Replaces the 0.1.6 and 0.1.7 section rules.

---

## [0.1.7] — 2026-11-04

### Workflow
- **Reproduction steps before the testing instructions on bug-fix PRs** (`CLAUDE.md` §0, drafts included): a `## How to reproduce (before this fix)` section, starting from code that still has the bug, with numbered steps that trigger it and what you see versus what you should see. The testing instructions then repeat the same steps on the PR's branch.

---

## [0.1.6] — 2026-11-04

### Workflow
- **Step-by-step testing instructions in every PR** (`CLAUDE.md` §0, drafts included): a `## How to test (step by step)` section for the owner's review, starting from setup (branch, local server, private window, data to load), then numbered steps naming what to click and what to expect, covering Simple/Detailed, both languages, phone width and the edge cases the change touches. Docs-only PRs list what to read instead. Kept separate from "How it was tested" and "Please check before merging".

---

## [0.1.5] — 2026-11-03

### Docs
- **Readings visual design locked** (Q17): `docs/VISUAL-DESIGN.md` §8.3 lays out Readings in both views: four stat tiles, the readings timeline, one case card per estimate → catch-up pair and per corrected bill, the "If a bill looks wrong" one-liners and the readings table. When the latest bill is estimated, its tile turns warn and Home adds a first flag.
- **Readings rules** (`docs/DESIGN.md` §5.3):
  - every estimated bill followed by an actual one is shown as a pair, with its factor over the usual daily use. The 1.4× threshold is dropped: it missed one sample pair (1.36×).
  - Estimation cost uses one method: the pair's kWh split by days, priced at each bill's own tiers and riders. That covers tier, rider and rate-change effects ($0.00 and $2.42 in the samples).

---

## [0.1.4] — 2026-11-03

### Docs
- **Consumption visual design locked** (Q17): `docs/VISUAL-DESIGN.md` §8.2 lays out Consumption in both views: the trend chip, four stat tiles, the "kWh a day, by month" chart with the AC-season band, the tier card with one stacked bar per rate period, and the year-over-year table. Detailed adds the sentences, a fifth tile, comparison cards with tables and the method notes.
- **Consumption rules** (`docs/DESIGN.md` §5.2): highest and lowest are by kWh a day and leave out estimate → catch-up pairs; seasonality spreads an estimate and its catch-up evenly over both periods, so one guess doesn't make one month look too low and the next too high.

---

## [0.1.3] — 2026-11-03

### Docs
- **Home visual design locked** (Q17): `docs/VISUAL-DESIGN.md` §8.1 lays out Home in both views: the hero (kWh, kWh a day, all-in ¢ per kWh, comparison chips) with the total-due card, one-line flags, the "Last 24 bills" chart and the "Show all bills" table. Detailed swaps in the sentences, full-sentence flags and chart notes.
- **Rate-change flag** (`docs/DESIGN.md` §5.1): the % prices the first new-period bill's kWh at old and new rates, leaving out the fuel and purchased-power riders. Those move every quarter, and in the samples a fuel drop hides almost the whole change (+4.8% vs +0.3% all-in).
- **Shared visual design** (also in the Consumption and Readings design PRs; whichever merges first brings it):
  - `docs/VISUAL-DESIGN.md`: principles (charts first, numbers before sentences, white page), the **Simple | Detailed** switch (Q18, one app-wide setting, default Simple), the **?** definitions panel, the app shell (a tab appears only once its page exists), colour and type tokens (Atkinson Hyperlegible Next + Mono, self-hosted), components and chart specs;
  - `docs/DESIGN.md`: points to the visual design; Simple/Detailed replaces "2–4 sentences first"; detail level in Settings (light theme only, Q19); calculation rows for estimation cost (even daily split in whole kWh, each line to the cent), catch-up pairs, seasonality and the rate-change %;
  - `docs/OPEN-QUESTIONS.md`: Q17 (design locked) and Q18 (Simple/Detailed and **?**) decided 2026-11-03, with the rules the locked mockups carry; Q19 (dark palette), Q20 (other tabs) and Q21 (benchmark) open;
  - `CLAUDE.md` and `README.md`: link the visual design; self-hosted fonts and a `fonts/` folder; the Simple/Detailed rule (`detailLevel`); colours from the token list; i18n key patterns for per-level copy and definitions.

---

## [0.1.2] — 2026-11-03

### Docs
- **Standalone wording**: removed references to another project from `CLAUDE.md` (workflow intro, §5 heading), `docs/DESIGN.md` (zero-install constraint), `docs/OPEN-QUESTIONS.md` (Q10) and the 0.1.0 entry below. Rules and decisions are unchanged; they now stand on their own.

### Workflow
- **PR labels and milestones**: `CLAUDE.md` §0 now requires labels on every new PR (added without asking) and asks the owner before assigning a milestone.

---

## [0.1.1] — 2026-11-03

### Docs
- **PRs are independent by default (`CLAUDE.md` §0).** Every new PR branches from `master` and targets `master`, so PRs can be merged in any order. A change that needs an unmerged PR waits for it to merge (work can be prepared locally meanwhile); stacking needs Luis's confirmation first. Stacks already open when the rule was added stay as they are.
- **Syncing with `master` renumbers a taken version (§0).** When a PR is out of date or conflicts with `master`, Claude merges `master` in. If the PR's version is already on `master`, Claude renumbers it to the next free version in a new commit, and comments on the PR.
- **Every change gets a version and a changelog entry (§9)**, documentation included. Documentation counts as a patch.

---

## [0.1.0] — 2026-11-02

### Docs
- **Functional design**: `docs/DESIGN.md` covers purpose, constraints, how bills get in, the internal bill model, the six tabs (Home, Consumption, Readings, Costs, Fuel Check, Big Consumers) plus Settings, calculation formulas, the rider explainer, external data sources with provenance rules, i18n, samples and v1 scope. It is written for any residential electricity bill (fixed charge, base tiers, riders, reading type, corrections) and keeps the Puerto Rico context.
- **Utility profiles**: `docs/BILL-FORMATS.md` holds every utility-specific fact. v1 has one profile, **LUMA Energy (Puerto Rico)**, covering:
  - who sets the rates, and the customer's rights;
  - the 4-page layout and its labels, and the `L`/`E` reading markers;
  - the rider table;
  - both observed formats, with public tariff rates only. **F1** runs until Jun 2026. **F2** applies to bills issued from Jul 1 2026: customer charge $4 → $8, one flat base rate of $0.08648, PENSIONES/PROVISIONAL removed, CILTA/SUBA repriced, same layout and labels. A worked comparison on an illustrative 1,000-kWh month leaves out FCA/PPCA;
  - corrected bills ("Ajustado");
  - the generation mix used by the Fuel Check.
- **Open questions**: `docs/OPEN-QUESTIONS.md` records the dated owner decisions Q1–Q14:
  - pdf.js import with a review card, no OCR;
  - no synthetic PDFs;
  - Fuel Check with "can / cannot prove" framing plus an implied-fuel-cost estimate;
  - cited island-average reference numbers;
  - one account per workspace;
  - last-4 redaction;
  - GitHub Pages with a local fallback;
  - 0.x versions;
  - **no AI tab, ever**.

  Q15 is answered by inference: a bill whose period spans a rate change is billed wholly at the new rates (format follows issue date). Q16 is reframed from LUMA's 2024 model-bill filing: "Ajustado" is a cancelled-and-rebilled period, not a meter letter. The design handles it without double-counting; it still needs testing on a real corrected bill.
- **Design consequences of the rate change**:
  - rate periods, with averages per period and a rate-change marker on every time chart;
  - the tier premium read from the rates ($0 in F2);
  - estimation cost across rate changes;
  - a "What changed" before/after card with a switchover note;
  - a current-bill estimated alert;
  - Home separating *this period's charges* from *total owed*.
- **Architect context**: `CLAUDE.md` sets out the workflow (a branch and PR per change, recorded approvals), plus the planned stack and structure, core rules, coding standards, naming, what not to do, testing and changelog discipline. It also has a rule that no figure from a real bill may appear anywhere in the repo, its commit messages or its PRs.
- **README**, MIT `LICENSE` and `.gitignore`. The `.gitignore` excludes any `*.pdf` and app state/export files; real bills are kept outside the repo.
- **`fuel-prices/` and `reference/`**: homes for committed public data, not yet written. `fuel-prices/eia-monthly.json` will hold the EIA series. `reference/appliances.json`, `household-kwh.json` and `heat-rates.json` will cite a source for every row.

### Samples
- **24 synthetic LUMA bills** (`samples/bills/2024-11.json` … `2026-10.json`, named by period-end month, combined in `samples/bills.json`), generated by `tools/make_samples.py` and verified by `tools/check_samples.py`.
  - They cover both bill formats: 20 × F1 and 4 × F2, with the bill spanning Jul 1 2026 billed wholly at F2 rates.
  - All identifying fields are fake, and the FCA/PPCA rates are invented.
  - They include two estimated months each followed by a catch-up (one per format), one corrected (cancelled-and-rebilled) bill, quarterly FCA/PPCA drift, PENSIONES/PROVISIONAL from Sep 2025 until the format change, and two carried balances.

### Technical
- Repository scaffold only. No application code yet.
- Project named **EnergíaPR** and hosted at `github.com/gitluis/energiapr`.
- `master` protected (Q10) by the repository ruleset `master`: PR required (0 approvals), conversation resolution required, force pushes and deletion blocked, no bypass actors.
