"""Synthetic example-bill PDFs (#64), shared by make_samples.py and check_samples.py.

Each example bill in samples/bills.json is rendered as text by `node tools/check_parser.js --print`
(the line layout docs/BILL-FORMATS.md records), with page 4's 13-month history drawn at the positions
`--items` gives (the two charts the parser reads by position, #141), and written as a plain, text-only PDF that the app's
PDF import reads like a real bill. Every page says it is an example: a banner across the top and a
large diagonal "EXAMPLE / EJEMPLO" mark. No logo, no utility styling, invented name and account.

Deterministic: the same bill always gives the same bytes (no dates or ids in the file), so
check_samples.py can prove every file in samples/pdf/ is one the generator wrote.
"""
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PDF_DIR = ROOT / "samples" / "pdf"

PAGE_W, PAGE_H = 612, 792          # US Letter, portrait
LEFT, TOP, LEADING = 36, 728, 13   # text starts under the banner
BANNER = "EXAMPLE BILL - NOT A REAL BILL  ·  FACTURA DE EJEMPLO - NO ES UNA FACTURA REAL"
MARK = "EXAMPLE · EJEMPLO"


def bill_text(ym):
    """Pages of text lines for the example bill whose period ends in ym (YYYY-MM)."""
    out = subprocess.run(["node", str(ROOT / "tools" / "check_parser.js"), "--print", ym],
                         check=True, capture_output=True, text=True, encoding="utf-8").stdout
    return [p.strip("\n").split("\n") for p in out.split("\f")]


def bill_items(ym):
    """Page 4's positioned history items [{s, x, y}, ...] for that bill, or [] when it has no 13-month history."""
    out = subprocess.run(["node", str(ROOT / "tools" / "check_parser.js"), "--items", ym],
                         check=True, capture_output=True, text=True, encoding="utf-8").stdout
    return json.loads(out)


def _esc(s):
    return s.encode("cp1252", "replace").replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


def _width(s, size):
    """Rough Helvetica width, enough to keep long rows on the page."""
    return len(s) * size * 0.5


def pdf_bytes(pages, items=None):
    """A text-only PDF (Helvetica, WinAnsi), one text row per line, with the example marks on every page.
    items: {page index: [{s, x, y}, ...]} draws that page's strings at their positions instead (page 4's history)."""
    objs = []

    def add(body):
        objs.append(body)
        return len(objs)

    font = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
    bold = add(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
    tree = add(b"")   # pages tree, filled below
    page_ids = []
    for n, lines in enumerate(pages, 1):
        ops = []
        # Diagonal mark, light grey, drawn first so the bill's text sits on top. Its baseline starts low on
        # the page, below the bill's last row, so the PDF reader never joins it to a bill line.
        ops.append(b"q 0.86 g BT /F2 52 Tf 0.819 0.574 -0.574 0.819 110 120 Tm (" + _esc(MARK) + b") Tj ET Q")
        # Banner across the top.
        ops.append(b"q 0.95 0.55 0.10 rg 0 %d %d 34 re f Q" % (PAGE_H - 34, PAGE_W))
        ops.append(b"BT /F2 10 Tf 1 g %d %d Td (" % (LEFT, PAGE_H - 22) + _esc(BANNER) + b") Tj ET")
        # The bill's rows: 9 pt, or smaller for a row that would run off the page.
        y = TOP
        for it in (items or {}).get(n - 1, []):
            ops.append(b"BT /F1 7 Tf 0 g %d %d Td (" % (it["x"], it["y"]) + _esc(it["s"]) + b") Tj ET")
        for line in ([] if (items or {}).get(n - 1) else lines):
            size = 9
            while size > 6 and _width(line, size) > PAGE_W - 2 * LEFT:
                size -= 0.5
            if line:
                ops.append(b"BT /F1 %s Tf 0 g %d %d Td (" % (str(size).encode(), LEFT, y) + _esc(line) + b") Tj ET")
            y -= LEADING
        # Footer: page number and the example note again.
        foot = "Example %d / %d  ·  Ejemplo %d / %d" % (n, len(pages), n, len(pages))
        ops.append(b"BT /F1 8 Tf 0.45 g %d 24 Td (" % LEFT + _esc(foot) + b") Tj ET")
        stream = b"\n".join(ops)
        content = add(b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream")
        page_ids.append(add(b"<< /Type /Page /Parent %d 0 R /MediaBox [0 0 %d %d] /Resources << /Font << /F1 %d 0 R /F2 %d 0 R >> >> /Contents %d 0 R >>"
                            % (tree, PAGE_W, PAGE_H, font, bold, content)))
    objs[tree - 1] = b"<< /Type /Pages /Kids [" + b" ".join(b"%d 0 R" % p for p in page_ids) + b"] /Count %d >>" % len(page_ids)
    info = add(b"<< /Title (Example bill - not a real bill) /Producer (EnergiaPR tools/make_samples.py) >>")
    catalog = add(b"<< /Type /Catalog /Pages %d 0 R >>" % tree)
    out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = []
    for i, body in enumerate(objs, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % i + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1)
    for off in offsets:
        out += b"%010d 00000 n \n" % off
    out += b"trailer\n<< /Size %d /Root %d 0 R /Info %d 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, catalog, info, xref)
    return bytes(out)


def name_of(bill):
    return bill["period"]["end"][:7] + ".pdf"


def build(bill):
    ym = bill["period"]["end"][:7]
    items = bill_items(ym)
    return pdf_bytes(bill_text(ym), {3: items} if items else None)
