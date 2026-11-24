# EnergíaPR

Understand your Puerto Rico electricity bill: how much power you use, how the price changed, and whether your meter was really read or the bill was estimated.

**Version:** v0.13.3 &nbsp;·&nbsp; **Stack:** Vanilla JS, HTML, CSS &nbsp;·&nbsp; **Install:** None &nbsp;·&nbsp; **Languages:** English, Español (follows the browser on a first visit)

## What it does

Add your electricity bills (PDF) or try the example bills, and see in plain language:

- **Home** — last month's use and charges, compared with the month before and the same month last year, plus flags for estimated bills, missing months, the fuel charge's share and rate changes.
- **Consumption** — kWh per month and per day, your highest and lowest months, the trend, the summer AC season and a typical Puerto Rico home for comparison.
- **Readings** — which bills were read and which were estimated, the catch-up bill that follows an estimate, and whether that cost you anything.

Your bills never leave your browser. There's no server, no account and nothing is uploaded. The app never stores your name, address, account number or meter number: to recognise a bill you already added it keeps a one-way code made from the account number, and that code stays in your browser too.

## Status

In development, before the first usable release (1.0.0). Built so far: **Home**, **Consumption**, **Readings**, **Settings** and **Latest changes** (what changed in recent versions, grouped by the day they came out, linked from the footer), plus **PDF import** (a bill is read in the browser and shown for review before it is saved), the **Explain** button and the **Word guide**. Bills are supported from one utility, **LUMA Energy (Puerto Rico)**, in both of its formats (before and after the July 2026 rate change).

The app is live at **[mienergiapr.com](https://mienergiapr.com)**, behind a sign-in for now (below). It also runs by opening `index.html` in a browser; either way, choose **Try with example bills** or **Add your bills** with the PDF of a LUMA bill. `samples/` has the 24 synthetic example bills (Oct 2024 → Oct 2026, both bill formats) used for development and testing, also as watermarked example PDFs in `samples/pdf/` for trying **Add your bills** without a bill of your own.

## Hosting

Every merge to `master` publishes the app to production, GitHub Pages at mienergiapr.com, through `.github/workflows/deploy-production.yml`, at its own domain, so the app has its own origin and no other Pages site can reach what it saves in the browser. Only the files the app loads are published (`index.html`, `js/`, `fonts/`, `reference/`, `fuel-prices/` and `samples/bills.json`, copied by `tools/collect_app_files.sh`): never the docs, the tools, the per-month samples or a PDF. Opening `index.html` locally keeps working.

For now the site sits behind **Cloudflare Access**: visitors sign in with an email on the owner's list and a one-time code. It is a gate, not secrecy: GitHub's servers can still be reached directly, which is fine because the site holds only the app and the example bills, never anyone's bills. Deleting the Access application (**EnergíaPR Production**) opens the site to everyone; staging has its own and stays locked. To let someone in, add their email to the Access application's Allow policy; the Free plan counts up to 50 people who sign in.

The owner switched it on (2026-11-19) with these one-time steps, in this order; they stay here for setting it up again:

1. Register the domain and point its DNS at GitHub Pages (GitHub's docs: *Managing a custom domain for your GitHub Pages site*), with Cloudflare's proxy **off** (grey cloud) so GitHub can issue the certificate. A Pages site takes one custom domain, so any other domain for the app is a redirect at the DNS provider, not a second site.
2. **Settings → Pages:** set **Source** to **GitHub Actions**, enter the custom domain, and tick **Enforce HTTPS** once GitHub has issued the certificate.
3. **Settings → Environments:** create `production` and, under **Deployment branches and tags**, choose **Selected branches** and add `master`, so only `master` can deploy to production. (GitHub adds this rule by itself only to an environment named `github-pages`; production used that name until #183. Delete `github-pages` once **Deploy to Production** has run green under the new name.)
4. **Cloudflare:** in Zero Trust, add a self-hosted Access application for the domain and `www` with an Allow policy listing the permitted emails (one-time PIN login). Add a second self-hosted application for the path `.well-known/acme-challenge/*` on the domain with a **Bypass** policy for **Everyone**, so Let's Encrypt can reach GitHub when the certificate is renewed (every few months); nothing is published at that path, so it opens nothing else, and without it renewal fails behind the sign-in. Set **SSL/TLS** to **Full (strict)**, then switch the domain's DNS records to **Proxied** (orange cloud). GitHub's DNS check may then report a failure; that is expected. If renewal still fails (**Settings → Pages** reports a certificate problem, or visitors get a Cloudflare 526 error), switch the records back to DNS only until the certificate is renewed (the sign-in is off meanwhile), then to Proxied again.
5. **Settings → Secrets and variables → Actions → Variables:** add `DEPLOY_PRODUCTION` with the value `true` (called `DEPLOY_PAGES` until #183).
6. Run **Deploy to Production** from the Actions tab (or merge a pull request) and open the domain: it asks you to sign in first.

### Staging

**dev.mienergiapr.com** shows every open pull request, so a change can be tested in a real browser before it merges, without a local checkout (#183, #225, `.github/workflows/deploy-staging.yml`). It opens with nothing chosen: a light grey bar across the top, with a work-zone stripe along its bottom edge, has a **PR** box, and the page below shows a card per pull request. Click or tap the box to list every open pull request, lowest number first, each with a **Ready** (green), **Draft** (grey) or **No app change** (greyed, dashed) pill and the one you're on ticked; type a number to match the start of PR numbers (12 → #12, #120, #121…; a leading # is fine) or a word to match titles, ignoring capitals and accents, then pick one with the mouse, or ↑ ↓ and Enter. Choosing one reloads the whole page as that pull request at its newest commit that changes the app, as if you had checked it out. The **Commit** list next to it holds the pull request's last 5 commits, newest first, with their message and date: a commit that changes no app files (a "Set PR number" or CHANGELOG-only commit, say) is greyed and shows the app it shares with the newest older commit that changes it, and a blue note under the bar says so; its footer still names it, so `/review-qa` finds the pull request's latest commit. The latest commit is marked **Latest**, plus **behind · N** (amber, commits behind `master`) or **conflicts** (soft red) when it isn't up to date (from GitHub's compare and mergeable flag; nothing while GitHub hasn't worked it out). A pull request with no app change is listed too: every commit shows `master` as Live has it, and it has no Edit. **Live**, at the right, shows what mienergiapr.com shows now: a copy of `master`, served from staging so your bills and the page carry over; it turns green, and clicking it again goes back to the commit you were on. Once a pull request is picked, the PR box and the Commit button get a blue border (the Commit button turns grey on Live). Switching keeps the page of the app you're on. On a phone the bar takes two rows (the PR box, then Commit, Live and Edit) and the closed PR box shows only the pull request's number. Each copy lives in its own folder, `dev.mienergiapr.com/pr-<N>/<commit>/` (`/pr-<N>/` opens the newest commit that changes the app), with Live at `/pr-<N>/live/`; its footer reads **Staging · Showing PR #N · commit abc1234**, or **Staging · Showing Live · commit abc1234** on Live. The bar and the commit are added at deploy time (`tools/staging_prs.py` lists the pull requests and their commits, `tools/make_staging_site.py` finishes each copy), never committed, so the app and production don't change. The whole site is rebuilt on every push to a pull request and whenever the list changes (a pull request opened, closed or merged, reopened, retitled, or moved between draft and ready); a closed pull request is gone on the next deploy. `master` comes here only as Live, rebuilt with the rest (a merge closes its pull request, which rebuilds the site), so Live follows `master`; a merge is still a production release. It runs on Cloudflare Pages (project `energiapr-staging`) behind its own Cloudflare Access application, **EnergíaPR Staging** (`dev.mienergiapr.com`, `energiapr-staging.pages.dev` and every `*.energiapr-staging.pages.dev` address), so it stays locked when production goes public, and sends `X-Robots-Tag: noindex, nofollow`. **Edit** in the bar (not on Live, which isn't a pull request, nor on a pull request with no app change) lets you change the pull request's text right on the page (click text and type; Enter or **Keep** keeps it, Esc or **Undo** undoes it) and leave notes on anything (Alt-click, press and hold on a phone, or **Add a note** under the text you're editing); it turns black while on, and links and buttons don't act. A second row in the bar counts the changes and has **Copy changes** and **Clear**. **Copy changes** gives one comment for the pull request: each text edit with its English or Spanish entry in `js/i18n/`, before and after, and the notes, with the page and language, ending with a reminder to check that no English edit was meant for the Spanish text or the other way round. Edits stay in that browser tab until you clear them, apart from the app's saved data (`tools/staging_edit.js`; layout and charts come in #210). Every pull request shares one origin there, so what you save carries over when you switch; that's fine, and **Erase data** is there when you want a clean start. People sign in with an allowed email and a one-time code (add them to the application's Allow policy); Claude signs in with its own service token (a **Service Auth** policy; the same token opens production while it's gated), kept in its session environment, never in the repository. The repository variable `DEPLOY_STAGING` switches it on or off.

One-time setup, in this order:

1. **Cloudflare Pages project, without publishing anything:** `npx wrangler@4 login`, then `npx wrangler@4 pages project create energiapr-staging --production-branch=master`. Don't connect it to Git.
2. **API token:** a custom token with **Account · Cloudflare Pages · Edit** on this account only. In **Settings → Secrets and variables → Actions**, add the secrets `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID`, and the variable `DEPLOY_STAGING` = `false`. In **Settings → Environments**, add `staging`: it gives each pull request a **View deployment** link to its folder on `dev.mienergiapr.com`, and a history of the deploys. It holds no secret and needs no protection rule; GitHub would also create it on the first deploy.
3. **Access, before the first deploy:** in the Pages project, **Settings → General → Enable access policy**. In Zero Trust, rename the application it creates **EnergíaPR Staging**, add the hostnames `energiapr-staging.pages.dev` and `dev.mienergiapr.com` next to `*.energiapr-staging.pages.dev`, and replace its policy with an Allow policy listing the permitted emails (one-time PIN). Production's application lists only `mienergiapr.com` and `www`, never a wildcard.
4. **Custom domain:** in the Pages project, **Custom domains → Set up a custom domain → `dev.mienergiapr.com`**. Cloudflare adds the DNS record and the certificate; no certificate bypass is needed.
5. Set `DEPLOY_STAGING` to `true` and run **Deploy to Staging** from the Actions tab: `dev.mienergiapr.com` asks for a sign-in, then shows the bar and a card per open pull request.
6. **Claude's access:** Zero Trust → **Access → Service auth → Service Tokens**: create `claude` (1 year), then add a **Service Auth** policy for it on **EnergíaPR Staging**, and the same on **EnergíaPR Production** while production is still behind its sign-in, so Claude can check a release after it merges (deleting production's application to go public removes that policy with it). Put the Client ID and Secret in Claude's session environment as `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET`, and allow `dev.mienergiapr.com` and `mienergiapr.com` in its network settings. One token for both: deleting it ends Claude's access to both at once. Rotate it before it expires.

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

*EnergíaPR v0.13.3 — personal project, MIT License (see `LICENSE`). Not affiliated with any utility, generator or regulator, including LUMA Energy, PREPA/AEE, Genera PR and the Negociado de Energía de Puerto Rico.*
