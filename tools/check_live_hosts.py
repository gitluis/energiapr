#!/usr/bin/env python3
"""Check that the live sites load no third-party script, Cloudflare's analytics beacon above all (#229).

Cloudflare Web Analytics adds its script (static.cloudflareinsights.com/beacon.min.js, reporting to
/cdn-cgi/rum) to a page while serving it, so it never shows in the repository. This script fetches the live
pages as served and fails when one carries the beacon (in a script or a data-cf-beacon attribute, not in
plain text such as a pull request's title on the staging start page), or loads a script, stylesheet, icon,
image, frame or preload from a host other than the page's own and the pinned CDN in CLAUDE.md §2. Reading the
HTML is enough: the beacon is written into it, no browser needed. It doesn't see requests the app's own
JavaScript makes at runtime (tools/check_app.py covers the app's own files).

By default it checks production's app and staging's start page, not a copy of the app on staging: add one
with --url, such as a pull request's Live copy (/pr-<N>/live/).

Staging sits behind Cloudflare Access (production did too, until v1.0.0). With a service token in the
environment (CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET) the pages are fetched past
the sign-in; without one, a staging page that answers with the sign-in is reported as not checked, never as
passed. Production answering with the sign-in is a failure.
The token is sent only to the hosts of the pages checked (never on a redirect to another host), and never printed.

    python3 tools/check_live_hosts.py                 # mienergiapr.com and dev.mienergiapr.com
    python3 tools/check_live_hosts.py --url https://dev.mienergiapr.com/pr-260/live/
    python3 tools/check_live_hosts.py --self-test     # the checks on built-in pages, no network

Exit code: 0 every page checked and clean, 1 a page failed, 2 a page couldn't be checked (and none failed).
Maintainer script, run by hand: nothing runs it on a schedule or in a workflow.
"""
import argparse, http.client, os, sys, urllib.error, urllib.parse, urllib.request
from html.parser import HTMLParser

DEFAULT_URLS = ["https://mienergiapr.com/", "https://dev.mienergiapr.com/"]
ALLOWED_HOSTS = {"cdn.jsdelivr.net"}          # the pinned CDN scripts (CLAUDE.md §2): Chart.js, pdf.js
BEACON_MARKS = ["cloudflareinsights.com", "/cdn-cgi/rum", "data-cf-beacon"]
SIGN_IN_HOST = ".cloudflareaccess.com"
PUBLIC_HOSTS = {"mienergiapr.com"}          # open to everyone since v1.0.0 (#266): a sign-in there is a failure
UA = "energiapr-check-live-hosts/1"


TOKEN_HEADERS = ("CF-Access-Client-Id", "CF-Access-Client-Secret")
LINK_RELS = {"stylesheet", "preload", "modulepreload", "icon", "apple-touch-icon", "manifest"}


class Loads(HTMLParser):
    """Collects what a page loads ((kind, URL): scripts, stylesheets, icons, preloads, images, frames)
    and where the beacon could hide (script bodies, script src, data-cf-beacon attributes)."""
    def __init__(self):
        super().__init__()
        self.loads = []
        self.code = []          # script src and inline script text, where the beacon marks count
        self._in_script = False

    def handle_starttag(self, tag, attrs):
        a = {k: (v or "") for k, v in attrs}
        if "data-cf-beacon" in a:
            self.code.append("data-cf-beacon")
        if tag == "script":
            self._in_script = True
            if a.get("src"):
                self.loads.append(("script", a["src"]))
                self.code.append(a["src"])
        elif tag == "link" and a.get("href") and LINK_RELS & set(a.get("rel", "").lower().split()):
            rels = set(a.get("rel", "").lower().split())
            kind = "stylesheet" if "stylesheet" in rels else (a.get("as", "").lower() or ("script" if "modulepreload" in rels else "preload")) if rels & {"preload", "modulepreload"} else "icon"
            self.loads.append((kind, a["href"]))
        elif tag in ("img", "iframe", "frame", "embed") and a.get("src"):
            self.loads.append(("image" if tag == "img" else "frame", a["src"]))

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag == "script":
            self._in_script = False

    def handle_endtag(self, tag):
        if tag == "script":
            self._in_script = False

    def handle_data(self, data):
        if self._in_script:
            self.code.append(data)


def check_html(url, html):
    """Problems in one served page, as a list of short sentences (empty when clean)."""
    problems = []
    parser = Loads()
    parser.feed(html)
    parser.close()
    code = "\n".join(parser.code).lower()
    for mark in BEACON_MARKS:
        if mark in code:
            problems.append(f"Cloudflare's analytics beacon is in the page ({mark})")
    own = urllib.parse.urlsplit(url).hostname
    for kind, src in parser.loads:
        host = urllib.parse.urlsplit(urllib.parse.urljoin(url, src)).hostname
        if host and host != own and host not in ALLOWED_HOSTS:
            problems.append(f"{kind} from another host: {host}")
    return sorted(set(problems))


class SameHostToken(urllib.request.HTTPRedirectHandler):
    """Follows redirects, but drops the Access token when one leads to another host."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new is not None and urllib.parse.urlsplit(newurl).hostname != urllib.parse.urlsplit(req.full_url).hostname:
            for h in TOKEN_HEADERS:
                new.remove_header(h.capitalize())
                new.remove_header(h)
        return new


def fetch(url):
    """(status, final URL, HTML). Sends the Access service token when the environment has one."""
    headers = {"User-Agent": UA, "Cache-Control": "no-cache"}
    cid, secret = os.environ.get("CF_ACCESS_CLIENT_ID"), os.environ.get("CF_ACCESS_CLIENT_SECRET")
    if cid and secret:
        headers[TOKEN_HEADERS[0]] = cid
        headers[TOKEN_HEADERS[1]] = secret
    req = urllib.request.Request(url, headers=headers)
    opener = urllib.request.build_opener(SameHostToken)
    try:
        with opener.open(req, timeout=20) as r:
            return r.status, r.geturl(), r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, e.geturl() or url, e.read().decode("utf-8", "replace")


def check_url(url):
    """('pass' | 'fail' | 'skip', message)."""
    try:
        status, final, html = fetch(url)
    except (urllib.error.URLError, OSError, http.client.HTTPException) as e:
        return "skip", f"couldn't reach it ({getattr(e, 'reason', e)})"
    if (urllib.parse.urlsplit(final).hostname or "").endswith(SIGN_IN_HOST) or (status in (401, 403) and "cloudflareaccess" in html.lower()):
        has_token = bool(os.environ.get("CF_ACCESS_CLIENT_ID") and os.environ.get("CF_ACCESS_CLIENT_SECRET"))
        why = "the service token was refused" if has_token else "set CF_ACCESS_CLIENT_ID and CF_ACCESS_CLIENT_SECRET"
        if urllib.parse.urlsplit(url).hostname in PUBLIC_HOSTS:
            return "fail", "got the Cloudflare Access sign-in: production is open to everyone since v1.0.0 (#266)"
        return "skip", f"got the Cloudflare Access sign-in, not the page ({why})"
    if status >= 400:
        return "skip", f"HTTP {status}"
    if urllib.parse.urlsplit(final).hostname != urllib.parse.urlsplit(url).hostname:
        return "fail", f"redirected to another host: {urllib.parse.urlsplit(final).hostname}"
    problems = check_html(url, html)
    if problems:
        return "fail", "; ".join(problems)
    return "pass", "no beacon, nothing loaded from another host"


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
        ("a data-cf-beacon attribute on its own", '<div data-cf-beacon=\'{"token":"abc"}\'></div>',
         ["Cloudflare's analytics beacon is in the page (data-cf-beacon)"]),
        ("the RUM endpoint in an inline script", "<script>navigator.sendBeacon('/cdn-cgi/rum?')</script>",
         ["Cloudflare's analytics beacon is in the page (/cdn-cgi/rum)"]),
        ("another host's script", '<script src="https://www.googletagmanager.com/gtag/js"></script>',
         ["script from another host: www.googletagmanager.com"]),
        ("another host's preloaded script", '<link rel="modulepreload" href="https://example.com/x.js">',
         ["script from another host: example.com"]),
        ("a preload with two rel words and an upper-case as", '<link rel="preload prefetch" as="SCRIPT" href="https://example.com/x.js">',
         ["script from another host: example.com"]),
        ("another host's font", '<link rel="preload" as="font" href="https://example.com/f.woff2">',
         ["font from another host: example.com"]),
        ("another host's stylesheet", '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=X">',
         ["stylesheet from another host: fonts.googleapis.com"]),
        ("a tracking pixel and a frame", '<img src="https://px.example.com/p.gif"><iframe src="https://ads.example.net/"></iframe>',
         ["frame from another host: ads.example.net", "image from another host: px.example.com"]),
        ("the app's own icons", '<link rel="icon" href="favicon.ico"><link rel="apple-touch-icon" href="icons/apple-touch-icon.png">', []),
        ("a link that only mentions a host", '<a href="https://static.cloudflareinsights.com">docs</a>', []),
        ("a start-page card quoting the beacon", '<p class="card">Block static.cloudflareinsights.com and data-cf-beacon (/cdn-cgi/rum)</p>', []),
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
