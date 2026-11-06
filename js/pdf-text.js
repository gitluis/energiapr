/* EnergíaPR — pdf-text.js
 * Loads pdf.js on demand (pinned, SRI, CLAUDE.md §2) and turns a PDF into lines of text per page,
 * rebuilt from the positions pdf.js gives each text item. Utility-generic: the LUMA parser
 * (js/parser-luma.js) takes the lines from here. Everything runs in this browser; the file never
 * leaves the machine. Async work lives here and in handlers, never in a registerView callback.
 *
 * The worker is on another origin (the CDN), so pdf.js wraps it in a blob; when a worker can't
 * start at all (some file:// setups) pdf.js falls back to parsing on the main thread by itself.
 */
'use strict';

const PdfText = {
  LIB: {
    version: '3.11.174',
    src: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
    integrity: 'sha384-/1qUCSGwTur9vjf/z9lmu/eCUYbpOTgSjmpbMQZ1/CtX2v/WcAIKqRv+U1DUCG6e',
    worker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'
  },
  _loading: null,

  /** Resolves with pdfjsLib, inserting the script tag the first time. Rejects when the CDN can't be reached. */
  load() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (PdfText._loading) return PdfText._loading;
    PdfText._loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = PdfText.LIB.src;
      s.integrity = PdfText.LIB.integrity;
      s.crossOrigin = 'anonymous';
      s.onload = () => {
        if (!window.pdfjsLib) { PdfText._loading = null; reject(new Error('pdfjs-missing')); return; }
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PdfText.LIB.worker;
        resolve(window.pdfjsLib);
      };
      s.onerror = () => { s.remove(); PdfText._loading = null; reject(new Error('pdfjs-load')); };
      document.head.appendChild(s);
    });
    return PdfText._loading;
  },

  /** file: File | Blob → Promise<{ pages: string[][], numPages }>. */
  extract(file) {
    return PdfText.load()
      .then(lib => file.arrayBuffer().then(buf => lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true }).promise))
      .then(doc => {
        const pages = [];
        let chain = Promise.resolve();
        for (let n = 1; n <= doc.numPages; n++) {
          chain = chain.then(() => doc.getPage(n)).then(page => page.getTextContent()).then(tc => { pages.push(PdfText.linesOf(tc)); });
        }
        return chain.then(() => { try { doc.destroy(); } catch (e) { /* already closed */ } return { pages, numPages: doc.numPages }; });
      });
  },

  /**
   * Text items → lines: items are grouped by baseline (y), ordered left to right, and joined with a
   * space wherever there is a visible gap, so a label and its figure on the same row end up on one
   * line whatever order the PDF stored them in. Two columns at the same height merge into one line;
   * the parser reads the figure right after each label, so that is harmless.
   */
  linesOf(tc) {
    const items = (tc.items || []).filter(i => i.str && i.str.trim()).map(i => ({
      s: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0,
      h: Math.abs(i.height || i.transform[3] || i.transform[0]) || 10
    }));
    items.sort((a, b) => (b.y - a.y) || (a.x - b.x));
    const rows = [];
    items.forEach(it => {
      const r = rows[rows.length - 1];
      if (r && Math.abs(r.y - it.y) <= Math.max(2, it.h * 0.4)) r.items.push(it);
      else rows.push({ y: it.y, items: [it] });
    });
    return rows.map(r => {
      r.items.sort((a, b) => a.x - b.x);
      let s = '', end = null;
      r.items.forEach(it => {
        if (end != null && it.x - end > it.h * 0.12) s += ' ';
        s += it.s;
        end = it.x + it.w;
      });
      return s.replace(/\s+/g, ' ').trim();
    }).filter(Boolean);
  }
};
