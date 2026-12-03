#!/usr/bin/env python3
"""Check that the live sites load no third-party script, Cloudflare's analytics beacon above all (#229).

Cloudflare Web Analytics adds its script (static.cloudflareinsights.com/beacon.min.js, reporting to
/cdn-cgi/rum) to a page while serving it, so it never shows in the repository. This script fetches the live
pages as served and fails when one carries the beacon, or a script from a host other than the page's own and
the pinned CDN in CLAUDE.md §2. Reading the HTML is enough: the beacon is written into it, no browser needed.

Both sites sit behind Cloudflare Access for now. With a service token in the environment
(CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET, README.md, Hosting) the pages are fetched past the sign-in;
without one, a page that answers with the sign-in is reported as not checked, never as passed.
The token is sent only to the pages checked, and never printed.

    python3 tools/check_live_hosts.py                 # mienergiapr.com and dev.mienergiapr.com
    python3 tools/check_live_hosts.py --url https://dev.mienergiapr.com/pr-260/live/
    python3 tools/check_live_hosts.py --self-test     # the checks on built-in pages, no network

Exit code: 0 every page checked and clean, 1 a page failed, 2 a page couldn't be checked (and none failed).
Maintainer script, run by hand: nothing runs it on a schedule or in a workflow.
"""
import argparse, os, sys, urllib.error, urllib.parse, urllib.request
from html.parser import HTMLParser

DEFAULT_URLS = ["https://mienergiapr.com/", "https://dev.mienergiapr.com/"]
ALLOWED_HOSTS = {"cdn.jsdelivr.net"}          # the pinned CDN scripts (CLAUDE.md §2): Chart.js, pdf.js
BEACON_MARKS = ["cloudflareinsights.com", "/cdn-cgi/rum", "data-cf-beacon"]
SIGN_IN_HOST = ".cloudflareaccess.com"
UA = "energiapr-check-live-hosts/1"


class Scripts(HTMLParser):
    """Collects the src of every <script> and the href of every preloaded script."""
    def __init__(self):
        super().__init__()
        self.srcs = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script" and a.get("src"):
            self.srcs.append(a["src"])
        elif tag == "link" and (a.get("rel") or "").lower() in ("preload", "modulepreload") and a.get("as", "script") == "script" and a.get("href"):
            self.srcs.append(a["href"])


def check_html(url, html):
    """Problems in one served page, as a list of short sentences (empty when clean)."""
    problems = []
    low = html.lower()
    for mark in BEACON_MARKS:
        if mark in low:
            problems.append(f"Cloudflare's analytics beacon is in the page ({mark})")
    own = urllib.parse.urlsplit(url).hostname
    parser = Scripts()
    parser.feed(html)
    for src in parser.srcs:
        host = urllib.parse.urlsplit(urllib.parse.urljoin(url, src)).hostname
        if host and host != own and host not in ALLOWED_HOSTS:
            problems.append(f"script from another host: {host}")
    return sorted(set(problems))


def fetch(url):
    """(status, final URL, HTML). Sends the Access service token when the environment has one."""
    headers = {"User-Agent": UA, "Cache-Control": "no-cache"}
    cid, secret = os.environ.get("CF_ACCESS_CLIENT_ID"), os.environ.get("CF_ACCESS_CLIENT_SECRET")
    if cid and secret:
        headers["CF-Access-Client-Id"] = cid
        headers["CF-Access-Client-Secret"] = secret
    req = urllib.request.Request(url, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, r.geturl(), r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.geturl() or url, e.read().decode("utf-8", "replace")


def check_url(url):
    """('pass' | 'fail' | 'skip', message)."""
    try:
        status, final, html = fetch(url)
    except (urllib.error.URLError, OSError) as e:
        return "skip", f"couldn't reach it ({getattr(e, 'reason', e)})"
    if (urllib.parse.urlsplit(final).hostname or "").endswith(SIGN_IN_HOST) or (status in (401, 403) and "cloudflareaccess" in html.lower()):
        has_token = bool(os.environ.get("CF_ACCESS_CLIENT_ID") and os.environ.get("CF_ACCESS_CLIENT_SECRET"))
        why = "the service token was refused" if has_token else "set CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET"
        return "skip", f"got the Cloudflare Access sign-in, not the page ({why})"
    if status >= 400:
        return "skip", f"HTTP {status}"
    problems = check_html(final, html)
    if problems:
        return "fail", "; ".join(problems)
    return "pass", "no beacon, no third-party script"


def self_test():
    """The page checks on built-in pages: no network, no token."""
    own = "https://mienergiapr.com/"
    jsd = '<script src="https://cdn.jsdelivr.net/npm/chart.js@4.6.1/dist/chart.umd.min.js" integrity="sha384-x"></script>'
    beacon = ('<script defer src="https://static.cloudflareinsights.com/beacon.min.js/vcd15cbe7772f49c399c6a5babf22c1241717689176015" '
              'data-cf-beacon=\'{"token":"abc"}\' crossorigin="anonymous"></script>')
    cases = [
        ("the app's own scripts and the pinned CDN", f'<html><script src="js/core.js"></script>{jsd}</html>', []),
        ("an absolute link to its own host", '<script src="https://mienergiapr.com/js/ui.js"></script>', []),
        ("the injected beacon", f"<html><body>{beacon}</body></html>",
         ["Cloudflare's analytics beacon is in the page (cloudflareinsights.com)",
          "Cloudflare's analytics beacon is in the page (data-cf-beacon)",
          "script from another host: static.cloudflareinsights.com"]),
        ("the RUM endpoint in an inline script", "<script>navigator.sendBeacon('/cdn-cgi/rum?')</script>",
         ["Cloudflare's analytics beacon is in the page (/cdn-cgi/rum)"]),
        ("another host's script", '<script src="https://www.googletagmanager.com/gtag/js"></script>',
         ["script from another host: www.googletagmanager.com"]),
        ("another host's preloaded script", '<link rel="modulepreload" href="https://example.com/x.js">',
         ["script from another host: example.com"]),
        ("a preloaded font is not a script", '<link rel="preload" as="font" href="https://example.com/f.woff2">', []),
        ("a link that only mentions a host", '<a href="https://static.cloudflareinsights.com">docs</a>',
         ["Cloudflare's analytics beacon is in the page (cloudflareinsights.com)"]),
    ]
    bad = 0
    for name, html, want in cases:
        got = check_html(own, html)
        if got != sorted(want):
            bad += 1
            print(f"FAIL {name}: got {got}, want {sorted(want)}")
    print(f"{len(cases) - bad}/{len(cases)} self-test cases passed")
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--url", action="append", help="page to check (repeatable); default: production and staging")
    ap.add_argument("--self-test", action="store_true", help="check the page checks on built-in pages, no network")
    args = ap.parse_args()
    if args.self_test:
        return self_test()
    results = [(u, *check_url(u)) for u in (args.url or DEFAULT_URLS)]
    for url, state, msg in results:
        print(f"{ {'pass': 'PASS', 'fail': 'FAIL', 'skip': 'NOT CHECKED'}[state] } {url}: {msg}")
    states = {s for _, s, _ in results}
    return 1 if "fail" in states else 2 if "skip" in states else 0


if __name__ == "__main__":
    sys.exit(main())
