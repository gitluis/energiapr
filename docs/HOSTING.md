# Hosting

Where the app is published and how pull requests are previewed, with the one-time setup that lives in GitHub and Cloudflare rather than in the code.

| | Production | Staging |
|---|---|---|
| Address | mienergiapr.com | dev.mienergiapr.com |
| Shows | `master` | Every open pull request, plus `master` as **Live** |
| Host | GitHub Pages | Cloudflare Pages (project `energiapr-staging`) |
| Workflow | `.github/workflows/deploy-production.yml` | `.github/workflows/deploy-staging.yml` |
| Runs on | Every merge to `master` | Every push to a pull request, and every change to the list of pull requests |
| Switched by | Repository variable `DEPLOY_PRODUCTION` | Repository variable `DEPLOY_STAGING` |
| Sign-in | Cloudflare Access, **EnergíaPR Production** | Cloudflare Access, **EnergíaPR Staging** (always) |

Opening `index.html` locally works too, with neither. How staging looks and works (the bar, the Commit list, the Edit panel) is in `CLAUDE.md` §2 and on the site itself.

## Production

- **What's published:** only the files the app loads, copied by `tools/collect_app_files.sh`. Never docs, tools, the per-month samples or a PDF.
- **Own domain, own origin:** no other Pages site can reach what the app saves in the browser.
- **Sign-in:** for now visitors sign in with an email on the owner's list and a one-time code. It's a gate, not secrecy: GitHub's servers can still be reached directly, which is fine because the site holds only the app and the example bills. To let someone in, add their email to the Allow policy (the Free plan counts up to 50 people). Deleting the **EnergíaPR Production** application opens the site to everyone.

### One-time setup

Done by the owner on 2026-11-19, in this order:

1. **Domain:** point its DNS at GitHub Pages (GitHub's docs: *Managing a custom domain for your GitHub Pages site*), with Cloudflare's proxy **off** (grey cloud) so GitHub can issue the certificate. A Pages site takes one custom domain, so any other domain for the app is a redirect at the DNS provider.
2. **Settings → Pages:** **Source** = **GitHub Actions**, enter the custom domain, and tick **Enforce HTTPS** once the certificate is issued.
3. **Settings → Environments:** create `production`; under **Deployment branches and tags**, choose **Selected branches** and add `master`. (It was named `github-pages` until #183; delete that one once **Deploy to Production** runs green under the new name.)
4. **Cloudflare Access:** a self-hosted application for the domain and `www`, with an Allow policy listing the permitted emails (one-time PIN).
5. **Certificate renewal:** a second self-hosted application for the path `.well-known/acme-challenge/*`, with a **Bypass** policy for **Everyone**, so Let's Encrypt can reach GitHub every few months. Nothing is published there; without it, renewal fails behind the sign-in.
6. **Proxy:** **SSL/TLS** = **Full (strict)**, then the DNS records to **Proxied** (orange cloud). GitHub's DNS check may then report a failure; that's expected. If renewal still fails (a certificate problem in **Settings → Pages**, or a Cloudflare 526 error), switch the records to DNS only until it renews, then back to Proxied.
7. **Settings → Secrets and variables → Actions → Variables:** `DEPLOY_PRODUCTION` = `true` (called `DEPLOY_PAGES` until #183).
8. **First deploy:** run **Deploy to Production** from the Actions tab (or merge a pull request) and open the domain.

## Staging

- **What's published:** every open pull request's last 5 commits, each in `/pr-<N>/<commit>/`, and `master` as Live in `/pr-<N>/live/`. The staging bar is added at deploy time and never committed.
- **Sign-in, always:** application **EnergíaPR Staging** covers `dev.mienergiapr.com`, `energiapr-staging.pages.dev` and `*.energiapr-staging.pages.dev`. People sign in with an allowed email and a one-time code; Claude uses its own service token. Pages send `X-Robots-Tag: noindex, nofollow`.

### One-time setup

In this order:

1. **Pages project, without publishing anything:** `npx wrangler@4 login`, then `npx wrangler@4 pages project create energiapr-staging --production-branch=master`. Don't connect it to Git.
2. **API token:** a custom token with **Account · Cloudflare Pages · Edit** on this account only. In **Settings → Secrets and variables → Actions**, add the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, and the variable `DEPLOY_STAGING` = `false`.
3. **Settings → Environments:** add `staging` (no secret, no protection rule). It gives each pull request a **View deployment** link and a deploy history.
4. **Access, before the first deploy:** in the Pages project, **Settings → General → Enable access policy**. In Zero Trust, rename the application it creates **EnergíaPR Staging**, add `energiapr-staging.pages.dev` and `dev.mienergiapr.com` next to `*.energiapr-staging.pages.dev`, and replace its policy with an Allow policy listing the permitted emails (one-time PIN). Production's application never takes a wildcard.
5. **Custom domain:** in the Pages project, **Custom domains → Set up a custom domain → `dev.mienergiapr.com`**. Cloudflare adds the DNS record and the certificate.
6. **First deploy:** `DEPLOY_STAGING` = `true`, then run **Deploy to Staging** from the Actions tab.

## Claude's access

One Cloudflare service token lets Claude reach both sites past the sign-in (to review on staging and check a release after it merges):

1. Zero Trust → **Access → Service auth → Service Tokens**: create `claude` (1 year).
2. Add a **Service Auth** policy for it on **EnergíaPR Staging**, and on **EnergíaPR Production** while production has a sign-in.
3. Put the Client ID and Secret in Claude's session environment as `CF_ACCESS_CLIENT_ID` and `CF_ACCESS_CLIENT_SECRET` (never in the repository), and allow `dev.mienergiapr.com` and `mienergiapr.com` in its network settings.

Deleting the token ends Claude's access to both. Rotate it before it expires.
