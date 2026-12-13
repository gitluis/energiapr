# EnergíaPR — Visual Design

> Status: **locked 2026-11-03 (owner, in chat) for Home, Consumption and Readings; header, page width and chart sizes revised 2026-11-05 (owner, in chat, Q22).** Settings was built from this system without a mockup (Q20). Costs (§8.4) was built from this system without a mockup (v0.8.0) and its design locked 2026-11-09 (Q20). Fuel Check (§8.5) was built from this system without a mockup, compared against Home, and is approved or revised in its PR. Pages not built yet are listed in `docs/DESIGN.md` §12; this document covers only what is built.
>
> This document says how the app *looks and reads*. What each tab computes and why is in `docs/DESIGN.md`; utility wording (labels, reading markers, rider names, contacts) comes from the utility's profile in `docs/BILL-FORMATS.md`. Every figure quoted here comes from the synthetic samples in `samples/`.
>
> Reference mockups: the owner's "EnergíaPR Mockups" design canvas, page **V2** (private).

---

## 1. Principles

1. **Charts speak first.** Each tab is built around one chart. Text is kept to labels, short notes and the comparisons that matter.
2. **Numbers before sentences.** Key figures are set large; comparisons are chips ("↑ 26% vs Oct 2025"), not paragraphs.
3. **Simple by default, detail on demand.** Three layers, each opt-in:
   - the **Explain** button (§2) swaps the whole tab to a descriptive version;
   - the **Word guide** (§3), a row in the gear menu, opens the definitions panel;
   - **"Show …" expanders** hold the full tables.
4. **State is encoded in form, not only in colour.** Estimated = hatched; corrected = dashed violet outline; a new rate period = dashed vertical line plus a shaded band; good / warning / info = chip colour plus an icon.
5. **White page, quiet structure.** Cards are separated by a 1 px border, not shadows. The only shadows in the app are on the floating Word guide, the gear menu, the phone sheets and the first-visit tip card.
6. **The header always says whose data is on screen**: an "Example bills" tag while the synthetic samples are loaded, a "Your bills" tag once the user's own are.

---

## 2. Detail level: Simple | Detailed

The user never sees the words "Simple" or "Detailed": the default view has no name, and the descriptive view is an extra turned on with a button labelled **Explain** ("Explicar"). The two names stay in the docs and the code (`detailLevel`).

| | Simple (default) | Detailed |
|---|---|---|
| Opening | Key numbers as stat tiles or one large figure, plus comparison chips | The same facts as 2–4 plain-language sentences (the copy in `docs/DESIGN.md` §5) |
| Flags | One line each, side by side | One full sentence each, stacked |
| Charts | Title, legend, at most one footnote | Title, one-line subtitle, legend, explanatory notes |
| Supporting cards | Compact: mini chart plus chips | Full cards with sentences, tables and method notes |
| Tables | Behind "Show …" | Behind "Show …", with extra columns (e.g. kWh a day in year-over-year) |

Rules:

- **Same sections, same order, same charts and colours** in both views. Switching changes the amount of text, never the data or the layout grid.
- The control is the **Explain** button in the header (§4), a toggle with `aria-pressed`: off is Simple, on is Detailed. It is a round icon button the size of **Add bills** (`--ctl`), white with a grey outline (`--axis`) whether off or on, holding a light bulb (a flat-shoulder bulb with a filament, 20 px): a grey outline when off; when on, filled bright yellow (`--bulb-lit`) with an orange outline and filament (`--est-line`) and yellow rays (`--sun`). Only the bulb changes with the state, so switching it moves nothing else in the header (#155). Its name, "Explain", is its `aria-label` and shows in a small ink tooltip (like the data tag's) on hover and keyboard focus; phones have no hover, so there the name lives in the label alone. It is **one app-wide setting**, persisted with `lsSet('detailLevel', 'simple' | 'detailed')`, default `simple`, and reset by Settings → Erase data. Settings shows the same button as a plain action, labelled **Turn on** / **Turn off** (the card is already titled Explain), its bulb lit for Turn on and dark for Turn off (what the click gives, not the current state), with a two-line description of each state (`docs/DESIGN.md` §5.6).
- Both views' copy lives in i18n. Suggested key pattern: `home.simple.*` and `home.detailed.*`; shared labels stay unprefixed.

---

## 3. Word guide (the definitions panel)

The **Word guide** row of the gear menu (§4) opens a floating panel titled **"Word guide"** ("Guía de palabras"). It sits under the header, right-aligned, is at most 400 px wide (full width minus the gutter on phones), and scrolls inside itself. The × button, Esc and a click or tap anywhere outside it close it; a click inside (scrolling the terms) keeps it open. It fades out over about 150 ms, with no fade under `prefers-reduced-motion`. The row shows `aria-expanded` while the panel is open.

**Search** (#191): a plain magnifier icon sits right of the title, before the ×. Both are plain icons with no circle behind them (36 px targets, 44 px on touch screens); hovering either shows a light grey circle (`--surface-2`), and the magnifier also shows a **Search** / **Buscar** tooltip. Clicking it opens a search field *under* the title (the title stays), with the cursor in it; the magnifier turns blue (`--accent`) while the search is open, and its hover circle turns light blue (`--info-bg`). The field (placeholder **Search words** / **Buscar palabras**) filters the list on every letter, matching a term's name or its sentence, ignoring capitals and accents ("energia" finds "energía"); matched letters are highlighted (`--est-fill`), the list keeps its order, and a grey line above it gives the count ("5 words" / "5 palabras"). A × in the field clears the text and keeps the field open. Clicking the magnifier again clears the search and hides the field. In the field, Esc clears the text first, then hides the field; the next Esc closes the Word guide. With no matches it reads **No words match "…"** / **Ninguna palabra coincide con "…"**, a hint and a **Clear search** / **Borrar búsqueda** button. Closing the Word guide resets the search; it is never saved.

The panel shows the same list on every tab. Each entry is a term plus one or two plain sentences. The wording comes from i18n (`def.<id>.term`, `def.<id>.text`); profile-specific words (marker letters, rider codes, the regulator's name) are filled in from the active profile.

| id | Term | Meaning (generic) |
|---|---|---|
| `kwh` | kWh (kilowatt-hour) | The unit the meter counts; a 1,000-watt appliance running for one hour |
| `kwhDay` | kWh a day | A bill's kWh divided by its days; the fair way to compare bills of different lengths |
| `allIn` | All-in price (¢ per kWh) | This period's charges divided by kWh; includes every charge |
| `periodCharges` | This period's charges | What this bill's electricity cost, without carried balances |
| `totalDue` | Total due | This period's charges plus anything unpaid from before, minus credits |
| `actual` | Actual reading (<marker>) | Someone read the meter |
| `estimated` | Estimated reading (<marker>) | The utility guessed the use instead of reading the meter |
| `catchUp` | Catch-up | The first real reading after an estimate; includes what the estimate missed |
| `corrected` | Corrected bill | A past bill the utility cancelled and charged again on a later bill |
| `fixed` | Fixed charge | Charged for having an account, whatever you use |
| `base` | Base energy | The utility's own per-kWh price, possibly split into steps at a threshold |
| `rider` | Rider | A per-kWh charge the regulator approves outside the base rate, passed through and reconciled over time |
| `fuel` | Fuel rider | The rider for fuel burned to make the electricity; usually reset quarterly |
| `purchased` | Purchased-power rider | The rider for energy bought from private plants; usually reset quarterly |
| `ratePeriod` | Rate period | Bills priced with the same fixed charge and base rates |
| `regulator` | (regulator from the profile) | Who approves every rate |
| `advocate` | (consumer advocate from the profile) | Who represents customers |

---

## 4. App shell

**Header** (white, 1 px bottom border), wrapping on narrow screens, left to right:

1. **Logo**: a meter-dial mark (ink circle, sun-yellow arc, white needle) and the wordmark "Energía**PR**" with "PR" in the accent blue. **In December and January** (by the visitor's own date, `isHolidaySeason` in `js/core.js`) the mark has a small decorated tree standing on its right, as tall as the mark (gold star, two garlands, red, gold and white ornaments, a white outline where it overlaps the circle), which makes it about 40 px wide instead of 30; the rest of the year it is the plain mark. The link, its name for assistive technology and everything else in the header stay the same.
   **Tab and home-screen icon** (`icons/icon.svg`, `favicon.ico`, `icons/apple-touch-icon.png`): the plain mark all year, never the Christmas one, which is too wide to read at 16 px. On a dark browser the SVG swaps the face and needle (white face, ink needle, the same sun arc) so the circle doesn't vanish on a dark tab. A thin ring in the face's opposite colour (white round the ink face, ink round the white face) goes round it, so the circle also reads on a tab strip of its own colour: a private window is dark even when the browser's theme is light, and the icon follows the theme, not the window. The .ico keeps the light colours with its white ring; the home-screen icon is the mark on a white tile.
2. **Tabs**: Home · Consumption · Readings · Costs. Every tab is an icon and its name (house, plug, dial; Costs has no icon yet; the light bulb belongs to Explain alone, so the selected Consumption tab never looks like the Explain button beside it, #200). The active tab collapses to its icon in an ink pill (36 × 30 px) with its name as a tooltip and for assistive technology. On phones the tabs move to the bottom bar (below). A tab appears only once its page exists, so unbuilt pages never show an empty screen.
3. **Controls**, right-aligned:
   - the **data tag**: a quiet grey pill (`--surface-2`), as tall as the buttons, with a status marker and a label. **Example bills** with an orange ring (a 2 px `--est-line` border, no fill) while the samples are loaded; **Your bills** with a filled green dot (`--ok-dot`) once the user's own bills are. The tag is information, not a control: it has no outline, so it reads apart from the buttons beside it. The count ("24 example bills", "12 bills, saved only in this browser") shows in a small ink tooltip (`--ink` on `--on-dark` text) under the tag: right away on hover, on a tap (touch screens have no hover) and on keyboard focus. A tap elsewhere hides it, and Esc hides it until the tag is left. Screen readers read the count with the label. With nothing loaded there is no tag. The label changes with the dot, so colour is never the only signal;
   - a thin divider, then the **Explain** button (§2): a round icon button with the bulb. With no bills loaded there is nothing to explain, so it isn't shown (Add bills and the gear menu are);
   - the **Add bills** button, right after Explain so the two read as a pair: a round icon button (`--ctl` wide and tall, 44 px on touch screens) with a plus, the primary button (solid `--accent`) in every data state, and always named **Add bills** (*Añadir facturas*, #154). Its name is its `aria-label` and shows in a tooltip on hover and keyboard focus, like Explain's. Wherever else the app offers to add bills (the welcome card, Settings → Your data), Add bills is the primary button and comes first in its row; the buttons beside it (Try with example bills, Load example bills) are plain;
   - the **gear menu**: a gear icon with a small down arrow (up while open). It opens a 300 px menu under it with three rows, each with an icon: **Language** (an EN | ES pill, the current language pressed, the same setting as Settings → Language), **Word guide** (§3) and **Settings** (opens the page; the row is tinted while Settings is open, as is the gear). The menu closes on a choice, Esc or a click outside; switching the language keeps it open. The gear has no border.

**Wording**: the synthetic samples are called **example bills** everywhere the user reads ("Try with example bills", "Load example bills"). "Upload" is avoided: nothing leaves the browser.

The language is set in the gear menu or in Settings, which are one setting; a first visit follows the browser (Spanish when its first language is Spanish, English otherwise). Settings is **Configuración** in Spanish.

**Sizes**: the header is about 52 px tall. The logo mark is 30 px and the active tab's pill is the same height; each tab link still has a 44 px hit area. Controls are 36 px tall with a mouse and 44 px on touch screens (`pointer: coarse`).

**Phones** (760 px and narrower, #213): the header is one row down to 320 px wide: the logo and the wordmark (shown at every width), then **Explain**, **Add bills** and the gear, each a 44 px circle (the gear without its arrow; no tooltips, since phones have no hover, so the names are in the labels). There is no data tag and no menu button. The gear opens its menu as a sheet across the header's width, under it. At 340 px and narrower the gaps shrink from 8 to 4 px so the name still fits, also with the December–January logo.

**Examples strip** (phones only): while the example bills are loaded, a slim `--surface-2` strip sits under the header with the tag's orange ring, **Example bills** (*Facturas de ejemplo*) and, on the right, an underlined **Add yours** (*Añade las tuyas*) that opens the file picker like Add bills. It replaces the data tag on phones, so the screen still says when the numbers aren't the person's. Nothing shows with the person's own bills, and nothing on the review page, where bills are being added already.

**Bottom bar** (phones only, #213): the page tabs in a bar fixed to the bottom of the screen, white with a 1 px `--line` top border. One item per tab, in the header's order: the tab's icon (22 px) in a 36 px circle over its name (12 px, weight 600, `--muted`). The current page's icon sits in the dark circle the desktop tabs use (`--ink`, the icon `--on-dark`), its name in `--ink`, weight 700, marked `aria-current="page"`; the others have no circle. Finger down: a `--line` circle, slightly smaller (scale 0.92). Keyboard focus: a 3 px `--accent` ring around the item. Switching page fades the circle to the new item (about 0.18 s; none under `prefers-reduced-motion`), and the header doesn't move. Items share the width by the length of their names, so five names (with Costs and Fuel Check) fit whole at 320 px in both languages. The bar pads its bottom by the phone's home-indicator strip where there is one (`env(safe-area-inset-bottom)`, with `viewport-fit=cover` in the viewport tag), about 6 px elsewhere, and the page gets the same room at its foot so the footer and the last card clear it; toasts sit above it. **Pages that aren't tabs:** Settings, Latest changes and the three privacy pages keep the bar with no item marked (Settings' gear is dark instead, as on desktop); the privacy pages' bottom sheet (§8.4) opens just above the bar (`--bar-h`, the bar's own height) and slides all the way below it when shut. The review page and the bill editor have no bar, since their pinned Save / Cancel bars take that place (`registerView(…, { bottomBar: false })`).

**First-visit tips** (`js/tour.js`, `docs/DESIGN.md` §5.9): the control a step explains gets a blue ring (3 px `--accent` around a 3 px white gap) that follows it as the header changes and whenever the page moves under it (fonts loading, something added above or beside the app, such as staging's bar or Edit panel). On desktop the step is a white card, 320 px wide, under the control, with a small arrow pointing up at it and a soft shadow; it stays inside the window. On phones it is a sheet across the screen, full width with rounded top corners, sitting just above the bottom bar (at the bottom of the screen on the review page, which has no bar), so it never covers what it points at: a control the sheet would cover (the welcome card's Add bills on a short screen) is scrolled into the space above it, and while the sheet is open the page gets its height as room at its foot, so nothing stays out of reach under it. On the welcome screen the Add bills step rings the card's blue button; on phones the other steps ring the header's bulb and gear, and the pages step rings the whole bottom bar (its ring stays put as the page scrolls). When a step's control isn't on screen, the ring goes and the card waits at the bottom of the screen, on desktop too. In the card: the step count in small muted type, × top right, the title in bold, then the text; **Skip tips** is an underlined link on the left, **Back** an outlined button and **Next** / **Done** the primary button on the right. Keyboard focus goes to **Next** at each step.

**Content**: centered, max width 1400 px (`--page`, 1352 px of content), 24 px side gutter (16 px on phones), 24 px top padding. Sections are separated by a 24 px gap in Simple and 28 px in Detailed; a page with no Detailed content (Settings, Latest changes) keeps the 24 px gap, so it doesn't move when Explain is switched. Cards have 22 × 26 px padding.

**Footer** (muted 13 px text over a soft top border): on the left the app's label ("EnergíaPR vX.Y.Z"; on a pull request's branch "Staging · PR #N · abc1234" on its staging preview, the commit that preview was built from, and "Local · PR #N" in a local checkout (#187, #225, #239); on staging's copy of `master`, a pull request's Live, "Staging · Live · abc1234" (#183)), a middle dot and the **Latest changes** link (accent, underlined; bold on hover; ink and not underlined while on that page); on the right "Your bills never leave this browser." While a release the person hasn't seen has something visible, an 8 px accent dot follows the link text (screen readers get "new since your last visit").

---

## 5. Tokens

Defined once as CSS custom properties in `index.html` (`CLAUDE.md` §5: no hard-coded colours).

### 5.1 Colour

| Token | Hex | Use |
|---|---|---|
| `--bg` | `#FFFFFF` | Page and cards |
| `--ink` | `#13202D` | Primary text, active tab, selected language option, price line |
| `--ink-2` | `#2C3B49` | Secondary text |
| `--muted` | `#4A5866` | Labels, axis text, footnotes |
| `--line` | `#D6DEE5` | Card and header borders |
| `--line-soft` | `#E3E9EE` | Grid lines, dividers, table rows |
| `--control` | `#C9D3DC` | Button and language-pill borders |
| `--axis` | `#9AA9B6` | Chart baseline |
| `--surface-2` | `#F2F5F7` | Subtle fills: bar tracks, callouts, the panel's close button |
| `--band` | `#EEF2F6` | New-rate-period band, neutral chip |
| `--accent` | `#1F5C9E` | Brand blue: links, the headline kWh figure, primary button, focus ring |
| `--accent-hover` | `#14406F` | Link hover |
| `--bar` | `#2F6DB0` | kWh bars (actual) |
| `--peak` | `#D9841A` | Highest month's bar on the Consumption chart |
| `--bar-light` | `#9CC0E4` | First tier step |
| `--cell` | `#DCE8F5` | Actual-reading cells in the timeline |
| `--est-fill` / `--est-line` | `#FBE3BC` / `#C47612` | Estimated: hatch background / hatch stroke and outline |
| `--est-fill-hover` | `#EBC289` | Estimated, hovered: hatch background (`--est-line` at 30% over `--est-fill`) |
| `--est-text` | `#9A5A06` | Estimated figures and arrows |
| `--warn-bg` / `--warn-ink` | `#FFF3DC` / `#6B3E00` | Warning chips and flags |
| `--danger-ink` / `--danger-line` / `--danger-bg` | `#B5474B` / `#CF7376` / `#FDF2F2` | Settings' **Erase data** button: text / border / hover background (the confirm under it stays warn). `--danger-ink` is also the background of a delete question's **Delete** button (`.btn.destructive`, white text, `--ink` on hover) |
| `--info-bg` / `--info-ink` | `#E7F0F9` / `#173F66` | Info chips and flags |
| `--ok-dot` | `#2E9150` | Green status dot on the "Your bills" tag |
| `--bad-ink` | `#B3261E` | "then discarded" on the storage picture (privacy page 3) |
| `--ok-bg` / `--ok-ink` | `#E5F4EA` / `#1D5E33` | Good-news chips ("Nothing carried over", "Actual", credits) |
| `--corr` / `--corr-ink` / `--corr-card` | `#6B4FA0` / `#553C85` / `#A08BC6` | Corrected: chart outline / text / card dashed border |
| `--season` / `--season-ink` | `#FCF1D6` / `#6B4A00` | AC-season band and its label |
| `--sun` | `#F2B53A` | Logo arc only |
| `--c-base` / `--c-fuel` / `--c-purchased` / `--c-other` / `--c-fixed` | `#2F6DB0` / `#D9542B` / `#16967A` / `#E3A31A` / `#B04A8E` | Charge groups: base energy, fuel rider, purchased-power rider, subsidies and other riders, fixed charge. One colour per piece of the bill on every chart that splits a bill |
| `--tree` / `--tree-shade` / `--trunk` | `#2E9150` / `#23774A` / `#7A4E24` | Christmas logo only (December and January): the tree, its shaded side, its trunk |
| `--ornament` / `--star` / `--star-edge` | `#C8102E` / `#FFD43B` / `#C9961A` | Christmas logo only: red ornaments; star, garlands and gold ornaments; the star's edge |

Semantic colours (warn, danger, info, ok, est, corr) are separate from the accent. Estimated and actual also differ in pattern and lightness, never in hue alone. All text pairs meet 4.5:1.

The charge-group colours are a categorical set, used in the order listed (the bottom of a stacked bar first). That order passed a colour-blindness check of every neighbouring pair (worst: purchased power next to fuel, ΔE 11.5 for deutan vision, against a target of 8) with every colour inside the lightness band; the fixed charge's magenta sits next to base energy's blue only where a doughnut wraps round, and there a 2 px white gap and labelled amounts separate them. `--c-other` (yellow) is under 3:1 on white, so its amounts are always printed next to it. The fuel colour is a red-orange kept clear of the estimated amber (`--est-line`).

**Light only.** There is no dark palette and no theme control (`docs/OPEN-QUESTIONS.md` Q19).

### 5.2 Type

- **Atkinson Hyperlegible Next** (400, 500, 700, 800) for all UI and body text. It was designed for low-vision readers, which suits a non-technical audience. Fallback: `'Segoe UI', system-ui, sans-serif`.
- **Atkinson Hyperlegible Mono** (500, 600) for eyebrows (uppercase, 0.08em tracking), axis labels and in-chart figures. Fallback: `ui-monospace, monospace`.
- Loaded from Google Fonts. **No runtime network calls** (`CLAUDE.md` §7) means the font files must be **self-hosted in the repo** (SIL OFL), not linked from Google at runtime.
- `font-variant-numeric: tabular-nums` on every figure that can line up.

| Role | Size / weight |
|---|---|
| Hero figure (Home kWh) | 56 / 800 |
| Total due | 40 / 800 (44 in Detailed) |
| Stat tile figure | 32 / 800 (30 in Detailed) |
| Detailed lead sentence | 30 / 500, figures 800 |
| Detailed second sentences | 22 / 400, figures 700 |
| Section title | 20 / 800 (22 in Detailed) |
| Body, flags | 15–17 / 400 |
| Labels, chips, legends | 13–15 / 600–700 |
| Eyebrow (Mono, uppercase) | 12–13 / 600 |
| Chart labels (Mono) | 11–13 |

### 5.3 Shape

- Radius: 14 px for cards, 12 px for tiles and flags, 999 px for pills, chips, switch and round buttons, 3–6 px for bars.
- Borders: 1 px `--line` on cards; 2 px dashed `--corr-card` on a corrected-bill card.
- Touch targets ≥ 44 px on touch screens; with a mouse, header controls are 36 px. The visible focus state is a 3 px `--accent` outline.

---

## 6. Components

| Component | Anatomy |
|---|---|
| **Stat tile** | Bordered card: a muted label on top (with the period when relevant, e.g. "Highest · Jul 2026"), then the large figure with its unit in smaller muted type. Tiles in a row share one height; they wrap 4 → 2. **Phones** (under 520 px): a page's tiles are one bordered card with a row each and a thin `--line` between rows; the label on the left (it wraps), the figure on the right at 20 px (it never wraps) with its unit at 13 px; a tile's extra line runs full width under its row, and a warn or ok tile keeps its colour on its row. |
| **Chip** | A pill with optional arrow or icon, in one of four tones: neutral (`--band`), warn, info, ok. A chip that leads somewhere is a link (e.g. "↑ 55% vs Sep · Sep was estimated" opens Readings). |
| **Flag** | Shown only when true. Simple: icon plus one line, up to three side by side. Detailed: icon plus one full sentence, stacked. **Phones:** the flags are one block with a row each, each keeping its tone and icon, a 1 px white line between rows. |
| **Total-due card** | Eyebrow "Total due · <due date>", the amount, then an ok line ("Nothing carried over") or a carried-balance line in warn tone. **Phones:** the amount (30 px) and that line share one row under the eyebrow; the line drops under the amount when it doesn't fit. |
| **Chart card** | Title on the left, legend on the right (wrapping under on narrow screens), the chart, then at most one footnote under a divider. Detailed adds a subtitle and notes. |
| **Case card** | One per event (an estimate → catch-up pair, or a corrected bill): a title, a mini chart, a "×N usual" chip and a cost chip. |
| **Expander** | Pill button "Show …" / "Hide …" with a chevron and `aria-expanded`. Opens a bordered table card. |
| **Table** | Mono uppercase headers; numbers right-aligned in tabular figures; text columns left-aligned; status cells use chips. The table scrolls sideways inside its own card. |
| **Word guide** | §3. |
| **Latest changes tag** | A chip (above) with an icon and a label, one per kind of change: **New** (sparkles, info tone, #214; it was a star), **Improved** (up arrow, ok tone), **Fixed** (wrench, warn tone), **Removed** (trash can, neutral tone). Each icon is centred on its 24-unit box, so it sits in the middle of the chip beside the label (#198). Smaller than a page chip (26 px, 13 px type) and all one width, 112 px, the widest tag in either language, so the tags line up (#214; it was at least 96 px). Each tag sits on its own row, with the line's text under it, 6 px below, at full width (16 px type), on every screen (#267; on a computer the text used to sit beside the tag); a version's lines are 12 px apart. |
| **Latest changes day** | A day's heading over its versions (#185): the date at 22 px, weight 800 (20 px on phones), with the count beside it in muted 14 px (under it on phones), over a 1.5 px `--line` rule (#202; it was 2 px); the versions under it keep their 1 px `--line-soft` rules, minus the first one's. A version's own date line is gone; its number is the **version pill** on the right (below). The number of versions shown sits beside the page title, on its baseline, in muted 16 px weight 600 (15 px on phones), like a day's count ("18 versions"); the title sits 26 px above the first day (20 px on phones), with no note line or opening line (#202). |
| **Latest changes scorecards** | Four white cards between **Back** and the title (#202), `--line` border, `--r-card`, 16 × 18 px padding, 14 px apart, 6 px under Back and 34 px over the title (28 px on phones): a 14 px weight-700 label with a 17 px icon (clock and sparkles in `--accent`, the Improved tag's up arrow in `--ok-ink`, the Fixed tag's icon in `--warn-ink`), the value at 34 px weight 800, and a muted 14 px line under it ("N days ago" under the version, "in the last N days" under the counts). Desktop: one row, Last update a little wider (1.3 : 1 : 1 : 1). Phones: one card (`--line` border, `--r-card`) with a row per scorecard, split by 1 px `--line-soft` lines: the label and its muted line on the left, the value at 22 px weight 800 on the right, 11 × 14 px padding, 13 px text, like the other pages' phone tiles. |
| **Version pill** | A version's number on Latest changes (#214): `vX.Y.Z` in a grey pill sized to its text (`--surface-2`, 1 px `--line` border, `--r-pill`, 0 × 11 px padding), as tall as the tags (26 px) and in their type (13 px, weight 700, `--ink-2`). On every screen (#267): on the first tag's row, on the right, with each line's text full width under its tag; a version with only a behind-the-scenes line gives it a row of its own above the line. (Desktop used to give it its own column, level with the first tag, with the lines wrapping 24 px before it.) |
| **Live tag** | The version in use (#214; it was a grey circle with a dot and a tooltip in #202): a 9 px `--ok-dot` dot and **Live** / **En vivo** in `--ok-ink` on `--ok-bg`, the same height and type as the version pill, 8 px before it. No tooltip, not focusable; screen readers hear **Current version (live)** from sr-only text. |

---

## 7. Charts

Shared rules:

- Colours come from tokens. Text uses `--muted` (axes) or `--ink` (values).
- The legend sits outside the plot. Key values are labelled in the chart (e.g. the latest price), not left to hover.
- **Rate-period boundary**: a dashed `--ink` vertical line, the label "New rates · <Mon YYYY>", and a `--band` fill after it. Its legend swatch shows the same thing: a dashed line with the band beside it.
- **Room**: the two Chart.js charts are 380 px tall; legends are 14 px with 18 px between entries.
- **Estimated** marks use a 45° hatch (`--est-fill` / `--est-line`). **Corrected** marks get a dashed `--corr` outline.
- **A hovered bar** gets a thin (1 px) `--ink` outline on every bar chart, and its fill turns a shade darker. A hatch's background turns `--est-fill-hover`, clearly darker so the whole bar changes tone like a plain bar, and its stripes take Chart.js's hover shade of `--est-line` so they keep their contrast. The outline is set once for all charts and is drawn inside the bar, so nothing shifts.
- Below about 760 px, charts **scroll sideways inside their card** instead of shrinking their labels. A chart of bills opens scrolled to the **newest bill** (bills run oldest to newest), and scrolling left reaches the older ones. When the page redraws itself (the Explain button, the language, a tap on a bar), each chart stays where it was scrolled; opening the page again starts at the newest bill.

| Chart | Tab | Spec |
|---|---|---|
| **Last 24 bills** | Home | Bars of kWh per bill on the left axis. A line of the all-in ¢/kWh on the right axis, drawn in `--ink` with a white halo, with its endpoint dotted and labelled. Bars up to 40 px wide. Hatched estimated bars, a corrected outline, the rate-period boundary, month labels and a year label at each January. |
| **kWh a day, by month** | Consumption | One bar per bill, oldest on the left and newest on the right, for the latest 24 months at most; a missing bill keeps an empty slot for each month it leaves out. Each bar has its value on top, narrower than the bar: every month gets at least 42 px, so on a phone the chart scrolls further rather than squeezing its bars (24 months are about 1070 px wide). A value too long to fit even so (e.g. 1000.0) is left out when it would touch a neighbour's (the tooltip still shows it), keeping the Highest bar's and the newest bar's. Bars up to 64 px wide. Month labels and a year label under the first bar and each January, as on Home. The Highest tile's bill is `--peak` (amber), and the legend shows **Highest month** only when that bill is on the chart; the tile's figure stays ink. An AC-season band (`--season`) shades each Jun–Oct stretch shown, labelled when at least three months wide (or the widest one). An estimated bill and its catch-up count as their combined kWh ÷ combined days (`docs/DESIGN.md` §5.2). A dashed benchmark line appears once a cited figure exists. |
| **First <threshold> kWh vs the rest** | Consumption | One horizontal stacked bar (44 px tall) per rate period, on a shared scale: tier 1 in `--bar-light`, the rest in `--bar`, each labelled in kWh. Beside each bar, one chip: the tier premium ("+0.62¢ above 425 · ≈ $5.47/mo", warn) or "Same price for every kWh" (ok). |
| **Readings timeline** | Readings | One rounded cell (64 px tall) per bill showing its kWh a day. Actual cells are `--cell`; estimated cells are `--est-fill` with an `--est-line` border and a hatched strip. A curved arrow labelled "caught up" runs from each estimate to the next actual bill, and corrected bills get a dashed outline with a "corrected" label. Month and year labels sit below. |
| **Catch-up mini bars** | Readings | Two horizontal bars, 20 px tall (the estimate hatched, the catch-up solid) on a shared scale, with a dashed marker at "usual" (the trailing 6-bill mean). |
| **Bill, piece by piece** | Costs | A doughnut (cutout 64%) of the selected bill's five charge groups in the `--c-*` colours, with a 2 px white gap between slices and the total in the middle; beside it, each piece's $ and %. |
| **Where the money went** | Costs | One stacked bar per bill (last 24) in the five charge groups, bottom to top base · fuel · purchased · other · fixed, with a 2 px white gap between pieces and a rounded top. Rate-period boundary as on Home; a corrected bill gets the dashed outline round the whole bar. The tooltip shows the month and the bill's total, then every piece's $ and % in the breakdown card's order (base energy first), and a footer line on a corrected bill; it replaces a per-bill table. Tapping a bar selects that bill above. |
| **Share bar** | Costs | One 14 px pill: fuel and purchased power as segments in their colours, the rest of the bill in `--band`. |
| **Rate sparkline** | Costs | Inline SVG on each line-item card: the rate on every bill in the item's group colour, gaps where a bill doesn't have it, the rate-period band and dashed line, and a dot on the latest value. |
| **Fuel charge vs fuel prices** | Fuel Check | Lines indexed to 100 at the first bill, one y-axis, a dashed `--ink-2` line at 100. Riders in their charge-group colours, 3 px (fuel; purchased power when toggled on); market prices 2 px in ink told apart by dash: Brent solid, natural gas dashed, diesel dotted, WTI dash-dot in `--muted`. Each line's latest index is labelled at its end. No rate-period band (riders aren't part of a rate period). |
| **Estimate range** | Fuel Check | The fuel rider (3 px, `--c-fuel`) over a `--band` area between the oil-plant line (dashed `--ink-2`) on top and the gas-plant line (dotted `--ink-2`) below, in ¢ per kWh from 0. Bills above the whole range get a dot. |

Implementation note: Chart.js (`CLAUDE.md` §2) draws the Home and Consumption charts, the Costs doughnut and stacked bars, and both Fuel Check charts. The rate-period line and bands, and the AC-season band, come from a small in-repo Chart.js plugin, so no annotation plugin is added. The timeline, the tier bars, the mini bars, the share bar and the rate sparklines are plain HTML/CSS/SVG.

---

## 8. Screens

Section order is the same in both views. Detailed only adds or lengthens text.

### 8.1 Home

| # | Simple | Detailed |
|---|---|---|
| 1 | **Hero**: eyebrow "<Month YYYY> bill · N days"; kWh at 56 px in `--accent`; "kWh/day" and "¢ per kWh, all-in" beside it (on phones in two columns under the kWh, each figure over its label); chips for vs the previous bill (warn plus "<Mon> was estimated" when it was) and vs the same month last year. **Total-due card** on the right. | The headline sentences from `docs/DESIGN.md` §5.1, plus the estimate note with a link to Readings. Total-due card with its due date and a sentence. |
| 2 | **Flags** row: estimated count · missing months · fuel share (only when it is the biggest piece) · rate change (§5.1 rule). | The same flags as full sentences. |
| 3 | **Chart card** "Last 24 bills", footnote "1 kWh = a 1,000-watt hair dryer running for 1 hour". | Subtitle, plus two notes: "What is a kWh?" and "Why the shaded area?". |
| 4 | Expander **"Show all bills"**: bill, days, kWh, kWh a day, reading, charges, ¢ per kWh. For the user's own bills, a small labelled pill sits right after each bill's month in the Bill column: pencil + **Edit** (`--accent` on `--bg`, `--control` border, 30 px tall, 36 px on touch screens, 13 px bold), or pencil + **Edited** on `--surface-2` in `--ink-2` once the bill has edits. The months are padded so the pills line up and stay visible on a phone without scrolling the table. No trash can: **Delete this bill** is an outlined warning button (`danger-outline`) at the bottom of the editor; its question puts **Cancel** first as a plain button and **Delete** second in red (`.btn.destructive`), with no blue button. | Same, plus a note that corrected bills show the rebilled amount once, and one when a bill has edits; the chart's notes count the edited bills it shows. |

### 8.2 Consumption

| # | Simple | Detailed |
|---|---|---|
| 1 | Eyebrow with the date range and a trend chip ("Rising · last 12 months"). | The average and trend sentences, and the kWh-a-day note. |
| 2 | **4 stat tiles**: average a month, average a day, highest, lowest (kWh a day, leaving out estimate/catch-up pairs). | 5 tiles (adds the trend), plus a note on the exclusion. |
| 3 | **Chart card** "kWh a day, by month", footnote "One bar per bill, oldest to newest · estimates spread evenly · benchmark" ("One bar per month" when months from a printed history are among the bars, #104). | Subtitle naming the peak and the low, the smoothing note, and a note when older bills are left out. |
| 4 | **Tier card**: one stacked bar per rate period, each with its chip. | Two comparison cards, one per rate period: stacked bar, a table (kWh, cost, price each) and the premium sentence, then a note that base energy is only part of the price. |
| 5 | Expander **"Show year over year"**: month, this year, year before, change, note chip. | Adds kWh a day for both years and longer notes. |

### 8.3 Readings

| # | Simple | Detailed |
|---|---|---|
| 1 | **4 stat tiles**: estimated readings (N of M), what estimates cost, bills corrected, latest reading (ok "Actual" or warn "Estimated"). | Count and cost as sentences, plus an ok/warn line on the latest reading. |
| 2 | **Timeline card** "Readings · kWh a day". | Subtitle and full legend wording. |
| 3 | **"What happened"**: one case card per estimate → catch-up pair, with "×N usual" and cost chips, and one per corrected bill (old → new amount, what changed, credit chip). | One card per pair with sentences and the cost explanation; a corrected-bill card with the reason, what changed and an old/new/credit table; a method note. |
| 4 | **"If a bill looks wrong"**: three one-liners (send a reading, object before the due date, outside help), with channels from the profile. | **"What you can do"**: three cards with the full wording from the profile. |
| 5 | Expander **"Show all readings"**: bill, reading, days, kWh, kWh a day, note. | Same, with longer notes. |

When the **latest bill is estimated**, the "Latest reading" tile turns warn, and Home adds a first flag: "Your latest bill was estimated. Send your own reading before <due date>." (`docs/DESIGN.md` §5.3).

### 8.4 Costs

Built like Home: a two-card top row (2 : 1, stacking on phones), flags, one main chart card, then supporting cards and expanders.

| # | Simple | Detailed |
|---|---|---|
| 1 | **Breakdown card**: eyebrow "<Month YYYY> bill · this period's charges", a **Bill** picker (newest first), the doughnut and a five-row list ($ and %, then the total). **Share card** on the right: "Fuel + purchased power", the % at 56 px, "of the <Mon YYYY> bill" and "$X of $Y", the share bar with its two labels, an info chip "Changes every quarter" and a link to Fuel Check once that page exists. | A lead sentence naming the biggest piece, and a note that the paper bill prints the same five pieces. The share card's text is a sentence: how much went to the two riders and that the regulator resets both every quarter. |
| 2 | **Flags** (only when true): "New charges since <month>: …", "Charges ended after <month>: …". | The same as full sentences. |
| 3 | **Chart card** "Where the money went, last 24 bills", legend of the five pieces, footnote "Hover a bar for its amounts. Tap it to see that bill above." | Subtitle (charges only, carried balances left out) and, when a bill was corrected, a note on the outlined bar. |
| 4 | **"What changed in <month>"** (latest rate change only): two tiles, old prices → new prices, for the same kWh; chips with the % leaving out fuel and the % with every charge; the switchover note when it applies; expander "Show every price, before and after" (charge, old, new, change; fuel and purchased power tagged "Changes every quarter"; removed riders as an ok chip). | One lead sentence with both prices and both %s, and the switchover note as full sentences. |
| 5 | **"Each charge, explained"**: one card per line item that appears on any bill, current items biggest first, ended ones last on a `--surface-2` card. Each card: colour swatch and name, "Now" (or "Until <month>") with the rate in ¢ per kWh (the fixed charge in $ a bill; base energy adds its rate above the threshold when it differs), the sparkline, chips, and a one-line meaning. | Adds the full meaning, who gets the money, how often it changes, and the average rate and $ over the bills. |
| 6 | Expander **"Why can they charge this?"**: four notes (who sets the prices, base rate vs. riders, a law or order behind each rider, your rights) and links to the regulator and the consumer advocate. | Same. |

Rates in ¢ show two decimals from 10¢ up and three below (11.01¢, 8.648¢, 0.085¢), so the small riders don't round to 0.

### 8.5 Fuel Check

Built like Consumption's opening (tiles) and Home's chart card, then supporting cards and an expander.

| # | Simple | Detailed |
|---|---|---|
| 1 | **4 stat tiles**: fuel charge on the latest bill (¢ per kWh), its change since the first bill (with from → to), Brent's change over the same months, and "Follows oil prices?" ("2 months behind" with an info chip "Follows closely" / "Follows loosely", "No clear pattern", or "Not yet" under 12 bills). | A hero card like Home's Detailed: eyebrow with the bill range, a lead sentence on the fuel charge, then the oil sentence and the delay sentence (with the correlation). |
| 2 | **Chart card** "Your fuel charge vs fuel prices": legend of the lines shown, a "Compare with" row of toggle pills (purchased-power charge, natural gas, diesel, WTI; 44 px, `aria-pressed`, each with its line swatch), the chart, footnote "Start = 100. Market prices: U.S. EIA monthly averages, through <month>.", and the note "Why Brent crude?" (Brent stands in for the residual fuel oil the plants burn; owner, 2026-11-06: always on screen). | Subtitle, and three notes: why start at 100, why Brent, and which fuels make the island's power (shares from the profile). |
| 3 | **Estimate card** "What the fuel would cost at market prices" with a neutral "Estimate" chip in the title; chips for bills above (warn), inside (ok) and below (neutral) the range, and "Using your assumptions" (info) once edited; the chart; footnote on what's left out; expander "Show the assumptions": four labelled number fields with units and source links, the Brent note, and "Back to the sourced values". | Subtitle, a lead sentence with the latest bill's charge against the gas and oil plant costs, and three notes: why a range, why it won't match exactly, what would stand out. |
| 4 | **"What this can and can't prove"**: two lists ("It can show" with an ok icon, "It can't prove" with a warn icon) and where fuel costs are reviewed, with links to the regulator and the consumer advocate. | Same. |
| 5 | Expander **"Show the monthly figures"**: bill, fuel charge, Brent, natural gas. | Adds the market month, the purchased-power charge, WTI and diesel. |

Settings adds a "Fuel price data" card: the months covered and when they were checked.

### 8.6 Privacy pages (Settings → Privacy)

Agreed by the owner on 2026-11-17 in the "Privacy pages final" canvas (pages *in*, *p1*, *p2*, *p3*; each with English, Spanish, phone English and phone Spanish boards), which replaces the Bill Preview sketches of 2026-11-09 and 2026-11-11. One version only: the pages are always Detailed (the header's Explain button shows on, lit and locked, "Always on for this page"). Text runs the full page width.

| # | What |
|---|---|
| in | **Settings → Privacy**: the lead sentence, then an `<ol>` of the three page titles as bold accent links, each after a 28 px `--accent` circle with its number (mono), the circles joined by a 2 px `--line` vertical line; 44 px rows. **Your data** ends its summary line with " · See where they're kept →". |
| top | On each page: "← Back", eyebrow "Privacy · n of 3", the title as an h2, one intro line (pointer and touch wording where they differ). Bottom: a 1 px `--line` divider, "← previous title" left and "Next: title →" right, bold accent, 44 px tall. |
| 1a | **Page 1, viewer card** (left, grows) and **side column** (right, ≈340 px; below on narrow screens). The stage shows the whole drawn page with no vertical scroll; Fit fills the width; it scrolls sideways only when zoomed past the width. Phones (≤ 760 px): the viewer card runs edge to edge (no side borders or radius) with 8 px stage padding. |
| 1b | **Pages card** (side column top): four thumbnails drawn from the field map, then − · % · + · **Fit**. Phones: a row of smaller thumbnails above the drawing instead. |
| 1c | **Marks**: saved = 2 px `--ok-dot` outline on `--ok-bg`; code = `--muted` box with a white lock; never = `--ink` box; skip = 45 % opacity. Each has a 22 px `--accent` numbered badge (a real button); the selected field's turn `--ink`. |
| 1d | **Panel** (2 px `--ink` border, as tall as its content): a grey 14 px line with the pages only, 26 px ink badge + name, status pill, one or two sentences, "How it works, on page 2 →" for code fields, then ‹ n of 16 › right-aligned. Phones: a fixed bottom sheet with a close button, opened by a tap. Then the legend card ("On this page", counts) and **Not printed on the bill** (numbered rows with their swatch, underlined names). |
| 2a | **Page 2, From your bill to the pages** (desktop): a card with three columns — numbers (48 px bordered buttons, 26 px grey badges), a gap for the lines, pages (opaque plates with a 32 px round icon, the name, and a mono "Not released yet" pill for pages not built, whose content is at 30 %). Lines are SVG cubic curves from the number's right edge to the page's left: 1.5 px `--line`, dashed to unreleased pages; the selected number's are 4 px `--accent`, drawn last so they sit on top. Below, the blue note with the number's badge. |
| 2b | **Phones**: the map gives way to a grid — 30 px number column, then one column per page icon (a `--surface-2` head row), a dot where the page uses the number (faded for unreleased pages), 44 px rows; the icon key under the note. |
| 2c | **The three codes**: per code a heading (grey badge, name, why) and a row of three boxes joined by arrows: made from (label + mono value), scrambled (`--surface-2`, lock, method), saved (2 px `--muted` border, the code shortened `xxxxxxxx…xxxxxxx`). Then **Your data is…**: four tiles (two columns under 1100 px). |
| 3a | **Page 3, The whole picture**: a card holding the SVG (960 × 760 viewBox on desktop, 358 wide top to bottom on phones; fonts from the tokens), numbered 24 px `--accent` circles, the device box `--ink`, the browser box `--accent`, the storage box `--ok-bg` / `--ok-dot` with a lock, GitHub Pages dashed, "then discarded" in `--bad-ink`. Each piece has a transparent button over it; the lit one gets a 4 px `--accent` outline. Beside it, a 320 px sticky panel like page 1's (badge, name, one line, eyebrow "What that means for you", ‹ n of 8 ›). Phones: a bottom sheet with ‹ › and a text "Close". |
| 3b | **Where your data goes when you…**: a table card, first column bold; numbers in the text are 18 px `--accent` circles. Phones: each row stacks (action above, answer below), no header. Then a `tone-ok` flag "Nothing reaches the internet ①." |
| 3c | **Check it yourself**: numbered steps (keys as `code.key`: `--surface-2`, 1 px `--control` border, 2 px bottom) beside a drawing of the developer tools (tab row with Application underlined in `--accent`, a tree, the first record of the example bill, and an `--ok-bg` note). One column under 1100 px; on phones the line "do it on a computer" shows under the intro. |
| 3d | **How to erase your data**: two tiles (one column on phones). |

**Links to page 1** elsewhere are plain bold accent links (`.keep-link`, never wrapped mid-phrase) reading "Privacy" ("Privacidad"), alone on the right of the footer (every page, the review page included). **Welcome close-up** (#106, reworked in #107 from the canvas *EnergíaPR: Bill close-up under the welcome card (#107)*, option A): when nothing is loaded, the welcome card spans the page and a card sits under it at the same width: eyebrow **Your privacy**, heading **What we use from a bill** (24 px, 22 px on phones), one sentence, then two columns (≈ 1.25 fr : 1 fr, stacked below 760 px). Left: a `--surface-2` panel holding the top of page 1 drawn at 13 px (12 px on phones) with its marks and no badges, fading out over its last 56 px. Right: the key, three rows in the order the marks appear on the bill (Never read · Turned into a code · Saved in this browser), each a button with the mark's swatch, a bold name and one plain line; pointing at a row (mouse), focusing it (keyboard) or tapping it (touch, a second tap turns it off) gives it an accent border and fades every other mark to 22 %, the lit ones with a 3 px outline (accent on the black and grey boxes). Under the key a muted line, "Point at one to see it on the bill." or, on touch screens, "Tap one…", then **See the whole example bill →** as a bold accent link to page 1.

---

## 9. Responsive and accessible

- Designed at 1440 px wide (1352 px content). Tile rows, flag rows and card rows wrap to fewer columns, then to one column on phones, where tiles and flags become one card with a row each (§6) so the first chart comes up sooner. Header controls wrap under the tabs on mid-width screens; on phones the tabs move to the bottom bar and the header keeps the logo, the name and three round buttons (§4).
- Units next to a number: **kWh/day** (ES **kWh/día**) with Explain off, **kWh a day** (**kWh al día**) with Explain on. Chart titles, legends, tooltips and table headers keep the full words.
- Charts and tables scroll sideways inside their own container; the page never scrolls sideways.
- Use real `<button>` and `<a>` elements. The Explain control is a button with `aria-pressed`; expanders, the Word guide row and the gear (a disclosure: its rows are ordinary buttons and links, not an ARIA menu) carry `aria-expanded`, and icon-only buttons an `aria-label`. The phones' bottom bar is a `<nav>` with the same name as the tabs ("Pages") and marks the current page with `aria-current`. Each chart is an image with an `aria-label` summarising what it shows.
- Respect `prefers-reduced-motion`: the only motion is the chevron rotation, the Word guide's fade, the bottom bar's circle fading to the current page and shrinking a little under a finger (§4), and the privacy pages' sheets sliding up above the bar; all of it is off with reduced motion.
