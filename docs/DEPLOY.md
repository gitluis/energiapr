# Deploying EnergíaPR

How the app is published, and how to move it to a custom domain. Decision Q22 (`docs/OPEN-QUESTIONS.md`): GitHub Pages at the default address now, a custom domain later.

Placeholders used below:

| Placeholder | Meaning | Example |
|---|---|---|
| `<github-user>` | GitHub account that owns the repo | `octocat` |
| `<repo>` | Repository name | `energiapr` |
| `<domain>` | The domain you buy (apex) | `example.com` |
| `<sub>` | Subdomain for the app, if you use one | `app` → `app.example.com` |
| `<custom-domain>` | The address the app will live at: `<domain>` or `<sub>.<domain>` | `app.example.com` |
| `<verification-code>` | Code GitHub shows when you verify the domain | — |

---

## 1. Publishing today (default address)

1. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. Merge to `master`. `.github/workflows/pages.yml` builds the site (only the files the app loads) and deploys it.
3. The app is at `https://<github-user>.github.io/<repo>/`.

**One origin per account.** Browsers keep saved data (IndexedDB, localStorage) per origin: scheme + host + port, not path. Every Pages site of the account shares `https://<github-user>.github.io`, so any other Pages site published from that account could read the app's saved bills. Until the app has its own domain, publish no other GitHub Pages site from that account.

---

## 2. Moving to a custom domain

Do it before many people use the app: **saved data does not move with the address.** Each new origin starts with empty storage, so everyone re-imports their bills once on the new address.

### 2.1 Choose and buy the domain

1. Pick `<custom-domain>`: either the apex (`<domain>`) or a subdomain (`<sub>.<domain>`). A subdomain is simpler to set up (one record) and leaves the apex free for other uses.
2. Buy `<domain>` from a registrar. Compare **renewal** prices, not just the first year.

### 2.2 Verify the domain on GitHub (first)

Verifying stops any other GitHub account from using your domain, so do it before any DNS points at GitHub.

1. On GitHub: your profile picture → **Settings** (account settings, not the repo) → **Pages** → **Add a domain**.
2. Enter `<domain>` → **Add domain**. GitHub shows a TXT record.
3. At your DNS provider, add it:

   | Type | Name | Value |
   |---|---|---|
   | TXT | `_github-pages-challenge-<github-user>` (full name: `_github-pages-challenge-<github-user>.<domain>`) | `<verification-code>` |

4. Check the record is live (immediate, or up to 24 hours):

   ```
   dig _github-pages-challenge-<github-user>.<domain> +nostats +nocomments +nocmd TXT
   ```

   It should print `<verification-code>`.
5. Back on GitHub, click **Verify** (if you left the page: Pages → ⋯ next to the domain → **Continue verifying**). Leave the TXT record in place for good; removing it un-verifies the domain. Verifying `<domain>` also covers its direct subdomains, such as `<sub>.<domain>`.

### 2.3 Set the domain on the repository

Do this **before** pointing DNS at GitHub; otherwise someone else could briefly claim it.

1. Repo → **Settings** → **Pages** → **Custom domain**: enter `<custom-domain>` → **Save**.
2. With the GitHub Actions deploy, **no `CNAME` file** is needed in the repo; GitHub ignores it if present. Don't add one.

### 2.4 Point DNS at GitHub Pages

**If `<custom-domain>` is a subdomain** (`<sub>.<domain>`):

| Type | Name | Value |
|---|---|---|
| CNAME | `<sub>` | `<github-user>.github.io` |

The target is the account address **without** the repo name. Don't use the `*.pages.github.io` address shown in the repo's Pages settings.

**If `<custom-domain>` is the apex** (`<domain>`): four A records, and the four AAAA records for IPv6 (keep the A records too).

| Type | Name | Value |
|---|---|---|
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| AAAA | `@` | `2606:50c0:8000::153` |
| AAAA | `@` | `2606:50c0:8001::153` |
| AAAA | `@` | `2606:50c0:8002::153` |
| AAAA | `@` | `2606:50c0:8003::153` |

Optionally add `CNAME www → <github-user>.github.io`; GitHub then redirects `www.<domain>` to `<domain>`.

Rules either way:
- **No wildcard records** (`*.<domain>`): they allow a domain takeover even when the domain is verified.
- **Cloudflare as DNS provider:** set these records to **DNS only** (grey cloud), not proxied, so GitHub can issue the HTTPS certificate.
- Check the IPs against GitHub's page (sources below) when you do this; they rarely change, but they can.

### 2.5 Turn on HTTPS

1. Repo → Settings → Pages: wait for the DNS check to pass (minutes, up to 24 hours).
2. Tick **Enforce HTTPS**. The option can take up to 24 hours to appear while the certificate is issued.

### 2.6 Check it

1. Open `https://<custom-domain>/` in a private window: the app loads, with no certificate warning.
2. Click **Try with sample bills**: the sample banner appears and the pages fill in.
3. Open `https://<github-user>.github.io/<repo>/`: it should forward to `https://<custom-domain>/`.
4. Actions → the latest **Deploy to GitHub Pages** run: its deploy URL is now `https://<custom-domain>/`.

### 2.7 Afterwards

- Record the domain in `docs/OPEN-QUESTIONS.md` (close Q22) and in `README.md`, in their own PR.
- Tell people to re-import their bills on the new address (their old saved data stays at the old origin).
- Other Pages sites can be published from the account again: the app's data now lives under its own origin.
- If the domain ever lapses or Pages is turned off, remove the DNS records at once, so nobody else can serve a site there.

---

## Sources

- [GitHub Docs — Managing a custom domain for your GitHub Pages site](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site): A/AAAA addresses, subdomain CNAME target, order of steps, no `CNAME` file with an Actions deploy, Enforce HTTPS, www redirects, wildcard warning. Read 2026-11-04.
- [GitHub Docs — Verifying your custom domain for GitHub Pages](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages): account-level domain verification with a TXT record.
