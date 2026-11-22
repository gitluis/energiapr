/* EnergíaPR — latest-changes.js: what changed in each version, for the Latest changes page (#153).
 *
 * One entry per app version, newest first. Every pull request that changes the app adds its entry at the top
 * (CONTRIBUTING.md §7): `version` and `date` stay null on the branch and are set by the version commit just
 * before merging, with the CHANGELOG; `date` is that day in Puerto Rico (AST, UTC−4, no daylight saving).
 * The page groups the versions by date and shows the newest 15, plus any more from the 15th's day, so the last day
 * is complete; the unversioned entry shows as
 * "Preview of PR #N" on a pull request's branch and must not reach master (tools/check_app.py).
 *
 * Fields: version ('0.10.2' or null), date ('YYYY-MM-DD' or null), summary (one line for the tip card, with
 * the tag of the main change, or null when nothing visible changed), lines (what the user notices; empty when
 * nothing visible changed), quiet (only when lines is empty: one line on the behind-the-scenes work, ending
 * "Nothing changes on screen."). tag: new | improved | fixed | removed.
 * Plain words, for the person using the app, in English and Spanish; no file names, no issue numbers. **x** is bold.
 */
'use strict';

const LatestChanges = {
  SHOW: 15,
  WINDOW: 30,   // the scorecards count the last 30 days, today included (#202)
  entries: [
    {
      version: null, date: null,
      summary: { tag: 'new', en: 'Cards at the top of Latest changes: last update, new, improved and fixes.', es: 'Tarjetas arriba en Últimos cambios: última actualización, novedades, mejoras y arreglos.' },
      lines: [
        { tag: 'new', en: 'At the top of **Latest changes**, four cards: when the app was last updated, and how many new things, improvements and fixes came out in the last 30 days.', es: 'Arriba en **Últimos cambios**, cuatro tarjetas: cuándo se actualizó la aplicación por última vez y cuántas novedades, mejoras y arreglos salieron en los últimos 30 días.' },
        { tag: 'improved', en: 'The version in use is marked with a green dot. Point at it or tap it to see “Current version (live)”.', es: 'La versión en uso tiene un punto verde. Pasa el cursor por encima o tócalo para ver «Versión actual (en vivo)».' }
      ]
    },
    {
      version: '0.12.0', date: '2026-11-21',
      summary: { tag: 'new', en: 'Search the Word guide: tap the magnifier by its title and type.', es: 'Busca en la Guía de palabras: toca la lupa junto al título y escribe.' },
      lines: [
        { tag: 'new', en: 'The **Word guide** can be searched: tap the magnifier next to its title and type a few letters. The list shows only the words that match, with the letters you typed highlighted. Capitals and accents don’t matter.', es: 'Ahora puedes buscar en la **Guía de palabras**: toca la lupa junto al título y escribe unas letras. La lista muestra solo las palabras que coinciden, con las letras que escribiste resaltadas. No importan las mayúsculas ni los acentos.' }
      ]
    },
    {
      version: '0.11.5', date: '2026-11-21',
      summary: { tag: 'new', en: 'In December and January, the logo has a Christmas tree beside it.', es: 'En diciembre y enero, el logo tiene un arbolito de Navidad al lado.' },
      lines: [
        { tag: 'new', en: 'For the holidays, the logo at the top has a small Christmas tree beside it in **December** and **January**. In February it goes back to the usual logo by itself.', es: 'Para las Navidades, el logo de arriba tiene un arbolito de Navidad al lado en **diciembre** y **enero**. En febrero vuelve solo al logo de siempre.' }
      ]
    },
    {
      version: '0.11.4', date: '2026-11-21',
      summary: { tag: 'improved', en: "What's new is now Latest changes, grouped by the day versions came out.", es: 'Qué es nuevo ahora se llama Últimos cambios y agrupa las versiones por día.' },
      lines: [
        { tag: 'improved', en: "**What's new** is now **Latest changes**, in the footer and on the page.", es: '**Qué es nuevo** ahora se llama **Últimos cambios**, en el pie de página y en la página.' },
        { tag: 'improved', en: "**Latest changes** groups versions by the day they came out: the date first, then every version from that day.", es: '**Últimos cambios** agrupa las versiones por el día en que salieron: primero la fecha y después todas las versiones de ese día.' }
      ]
    },
    {
      version: '0.11.3', date: '2026-11-21',
      summary: { tag: 'fixed', en: 'The + on Add bills is centred on its words, at any zoom.', es: 'El + de Añadir facturas queda centrado con sus palabras, con cualquier zoom.' },
      lines: [
        { tag: 'fixed', en: 'The **+** on **Add bills** sat a little off its words on the welcome card, and on both buttons when zoomed in. It is now centred, from normal size up to 500 %.', es: 'El **+** de **Añadir facturas** quedaba un poco desalineado con sus palabras en la bienvenida, y en ambos botones al ampliar. Ahora queda centrado, desde el tamaño normal hasta 500 %.' }
      ]
    },
    {
      version: '0.11.2', date: '2026-11-20',
      summary: { tag: 'fixed', en: 'Load example bills can no longer replace your own bills.', es: 'Cargar facturas de ejemplo ya no puede reemplazar tus facturas.' },
      lines: [
        { tag: 'fixed', en: 'In Settings, **Load example bills** shows only while nothing is saved, so it can no longer replace your own bills.', es: 'En Configuración, **Cargar facturas de ejemplo** solo aparece cuando no hay nada guardado, así que ya no puede reemplazar tus facturas.' }
      ]
    },
    {
      version: '0.11.1', date: '2026-11-20',
      summary: { tag: 'fixed', en: 'The + on Add bills lines up with its words.', es: 'El + de Añadir facturas queda alineado con sus palabras.' },
      lines: [
        { tag: 'fixed', en: 'The **+** on **Add bills** now lines up with its words.', es: 'El **+** de **Añadir facturas** ahora queda alineado con sus palabras.' }
      ]
    },
    {
      version: '0.11.0', date: '2026-11-20',
      summary: { tag: 'new', en: "A What's new page: see what changed in each version.", es: 'Una página Qué es nuevo: mira lo que cambió en cada versión.' },
      lines: [
        { tag: 'new', en: "A **What's new** page, opened from the footer next to the version. It lists what changed in the last 15 versions.", es: 'Una página **Qué es nuevo**, que abres desde el pie de página al lado de la versión. Muestra lo que cambió en las últimas 15 versiones.' },
        { tag: 'new', en: 'After each update, a blue dot and a short note point you to it once.', es: 'Después de cada actualización, un punto azul y una nota corta te llevan a ella una sola vez.' }
      ]
    },
    {
      version: '0.10.9', date: '2026-11-20',
      summary: { tag: 'new', en: "The review page says what's kept when you add bills.", es: 'La página de revisión dice qué se guarda cuando añades facturas.' },
      lines: [
        { tag: 'new', en: 'A note above **Add** says only the numbers on the page are kept in this browser, and the PDFs are discarded.', es: 'Una nota encima de **Añadir** dice que solo se guardan en este navegador los números de la página, y que los PDF se descartan.' },
        { tag: 'improved', en: 'The review page\'s button now says **Add N bills**, and the messages after it say added.', es: 'El botón de la página de revisión ahora dice **Añadir N facturas**, y los mensajes después dicen añadidas.' }
      ]
    },
    {
      version: '0.10.8', date: '2026-11-19',
      summary: { tag: 'new', en: 'Try the app with example PDF bills.', es: 'Prueba la aplicación con facturas de ejemplo en PDF.' },
      lines: [
        { tag: 'new', en: 'Example bills also come as PDFs, so you can try **Add bills** and the review page without a bill of your own.', es: 'Las facturas de ejemplo también vienen en PDF, así que puedes probar **Añadir facturas** y la página de revisión sin una factura tuya.' },
        { tag: 'improved', en: 'Every example bill now shows a full 13-month history.', es: 'Cada factura de ejemplo ahora muestra un historial completo de 13 meses.' }
      ]
    },
    {
      version: '0.10.7', date: '2026-11-19',
      summary: { tag: 'fixed', en: 'Readings reads better with only one bill.', es: 'Lecturas se lee mejor con una sola factura.' },
      lines: [
        { tag: 'fixed', en: 'With only one bill, Readings says it in one sentence instead of "1 of your 1 bills".', es: 'Con una sola factura, Lecturas lo dice en una oración en vez de "1 de tus 1 facturas".' }
      ]
    },
    {
      version: '0.10.6', date: '2026-11-19',
      summary: { tag: 'fixed', en: 'Erase data keeps your language.', es: 'Borrar datos mantiene tu idioma.' },
      lines: [
        { tag: 'fixed', en: '**Erase data** keeps the language you were using.', es: '**Borrar datos** mantiene el idioma que estabas usando.' },
        { tag: 'fixed', en: 'If erasing fails, your language and Explain setting stay as they were.', es: 'Si no se puede borrar, tu idioma y Explicar se quedan como estaban.' },
        { tag: 'fixed', en: 'Other open tabs of the app also show that your data was erased.', es: 'Las otras pestañas abiertas de la aplicación también muestran que se borraron tus datos.' }
      ]
    },
    {
      version: '0.10.5', date: '2026-11-19',
      summary: { tag: 'improved', en: 'Round Explain and Add bills buttons.', es: 'Botones redondos para Explicar y Añadir facturas.' },
      lines: [
        { tag: 'improved', en: '**Explain** and **Add bills** are round buttons in the header, Explain first.', es: '**Explicar** y **Añadir facturas** son botones redondos en el encabezado, Explicar primero.' },
        { tag: 'improved', en: 'When Explain is on, only the bulb lights up.', es: 'Cuando Explicar está prendido, solo se enciende el bombillo.' }
      ]
    },
    {
      version: '0.10.4', date: '2026-11-19',
      summary: { tag: 'improved', en: 'Add bills is always the blue button.', es: 'Añadir facturas siempre es el botón azul.' },
      lines: [
        { tag: 'improved', en: '**Add bills** stays the blue button, even once your bills are loaded.', es: '**Añadir facturas** sigue siendo el botón azul, aunque ya tengas facturas.' }
      ]
    },
    {
      version: '0.10.3', date: '2026-11-19',
      summary: { tag: 'improved', en: "Example bills follow LUMA's billing periods.", es: 'Las facturas de ejemplo siguen los periodos de LUMA.' },
      lines: [
        { tag: 'improved', en: "Example bills follow LUMA's billing periods: each one starts the day the previous one was read.", es: 'Las facturas de ejemplo siguen los periodos de facturación de LUMA: cada una empieza el día en que se leyó la anterior.' }
      ]
    },
    {
      version: '0.10.2', date: '2026-11-19',
      summary: { tag: 'improved', en: 'Clear everything is now Erase data.', es: 'Borrar todo ahora se llama Borrar datos.' },
      lines: [
        { tag: 'improved', en: "**Clear everything** is now **Erase data**, in red, so it's clear what it removes.", es: '**Borrar todo** ahora se llama **Borrar datos** y está en rojo, para que quede claro qué borra.' }
      ]
    },
    {
      version: '0.10.1', date: '2026-11-19',
      summary: { tag: 'fixed', en: 'The app opens even with an ad blocker on.', es: 'La aplicación abre aunque tengas un bloqueador de anuncios.' },
      lines: [
        { tag: 'fixed', en: 'The app opens even with an ad blocker on.', es: 'La aplicación abre aunque tengas un bloqueador de anuncios.' },
        { tag: 'improved', en: "If part of the app doesn't load, a message says what to do instead of a blank page.", es: 'Si una parte de la aplicación no carga, un mensaje te dice qué hacer en vez de dejar la página en blanco.' }
      ]
    },
    {
      version: '0.10.0', date: '2026-11-18',
      summary: { tag: 'new', en: 'Add one bill and see a whole year.', es: 'Con una sola factura ya ves un año completo.' },
      lines: [
        { tag: 'new', en: 'Add one bill and see a whole year. We now read the 13-month history printed on your bill.', es: 'Con una sola factura ya ves un año completo. Ahora leemos el historial de 13 meses que viene impreso en tu factura.' }
      ]
    },
    {
      version: '0.9.0', date: '2026-11-18',
      summary: { tag: 'removed', en: 'Bills are added as PDFs only.', es: 'Las facturas se añaden solo en PDF.' },
      lines: [
        { tag: 'removed', en: 'Saving your bills to a file and opening that file again. Add your bills as PDFs instead.', es: 'Guardar tus facturas en un archivo y volver a abrirlo. Ahora las facturas se añaden en PDF.' },
        { tag: 'improved', en: "If you pick a file that isn't a PDF, we tell you which one.", es: 'Si escoges un archivo que no es PDF, te decimos cuál.' }
      ]
    },
    { version: '0.8.3', date: '2026-11-18', summary: null, lines: [],
      quiet: { en: 'Behind-the-scenes work: test copies of the app now say which change they preview. Nothing changes on screen.', es: 'Mejoras internas: las copias de prueba de la aplicación ahora dicen qué cambio muestran. No cambia nada en pantalla.' } },
    {
      version: '0.8.2', date: '2026-11-18',
      summary: { tag: 'fixed', en: 'Settings no longer jumps when you switch Explain.', es: 'Configuración ya no se mueve al cambiar Explicar.' },
      lines: [
        { tag: 'fixed', en: 'Settings no longer jumps when you switch Explain on or off.', es: 'Configuración ya no se mueve cuando prendes o apagas Explicar.' }
      ]
    },
    { version: '0.8.1', date: '2026-11-18', summary: null, lines: [],
      quiet: { en: 'Behind-the-scenes work: test copies of the app now show the number of the change being tested. Nothing changes on screen.', es: 'Mejoras internas: las copias de prueba de la aplicación ahora muestran el número del cambio que se prueba. No cambia nada en pantalla.' } },
    {
      version: '0.8.0', date: '2026-11-18',
      summary: { tag: 'new', en: 'An Explain button and a Word guide.', es: 'Un botón Explicar y una Guía de palabras.' },
      lines: [
        { tag: 'new', en: 'An **Explain** button in the header. Turn it on to see what each chart means.', es: 'Un botón **Explicar** en el encabezado. Préndelo para ver qué quiere decir cada gráfica.' },
        { tag: 'new', en: 'A **Word guide** for the words on your bill. Find it in the gear menu.', es: 'Una **Guía de palabras** para los términos de tu factura. Está en el menú del engranaje.' },
        { tag: 'improved', en: 'Language and Settings moved into the gear menu.', es: 'El idioma y Configuración ahora están en el menú del engranaje.' }
      ]
    },
    {
      version: '0.7.16', date: '2026-11-18',
      summary: { tag: 'improved', en: 'A better header on phones.', es: 'Un encabezado mejor en el celular.' },
      lines: [
        { tag: 'improved', en: "On phones, the tag that says whose bills you're seeing stays in view.", es: 'En el celular, la etiqueta que dice de quién son las facturas siempre se ve.' },
        { tag: 'improved', en: 'Tap that tag to see how many bills are loaded.', es: 'Toca esa etiqueta para ver cuántas facturas hay.' },
        { tag: 'fixed', en: "The phone menu closes when you tap the page you're already on.", es: 'El menú del celular se cierra cuando tocas la página en la que ya estás.' }
      ]
    },
    {
      version: '0.7.15', date: '2026-11-17',
      summary: { tag: 'fixed', en: 'Numbers on phone charts no longer run together.', es: 'Los números en las gráficas del celular ya no se montan.' },
      lines: [
        { tag: 'fixed', en: 'Numbers on phone chart bars no longer run together.', es: 'Los números de las barras en las gráficas del celular ya no se montan uno encima del otro.' }
      ]
    },
    { version: '0.7.14', date: '2026-11-17', summary: null, lines: [],
      quiet: { en: 'Behind-the-scenes work: unused code was removed. Nothing changes on screen.', es: 'Mejoras internas: se quitó código que ya no se usaba. No cambia nada en pantalla.' } },
    {
      version: '0.7.13', date: '2026-11-15',
      summary: { tag: 'improved', en: 'The monthly chart now shows your bills in order, oldest to newest.', es: 'La gráfica mensual ahora muestra tus facturas en orden, de la más vieja a la más nueva.' },
      lines: [
        { tag: 'improved', en: 'The **kWh a day, by month** chart now shows one bar per bill, oldest to newest, with the year under the first bar and each January.', es: 'La gráfica **kWh al día, por mes** ahora muestra una barra por factura, de la más vieja a la más nueva, con el año debajo de la primera barra y de cada enero.' },
        { tag: 'fixed', en: 'Bills from across New Year no longer show up out of order.', es: 'Las facturas de fin y principio de año ya no salen en desorden.' },
        { tag: 'fixed', en: 'The highlighted bar is always the same bill as the **Highest** number above the chart.', es: 'La barra resaltada siempre es la misma factura que el número **Más alto** de arriba.' }
      ]
    },
    { version: '0.7.12', date: '2026-11-15', summary: null, lines: [],
      quiet: { en: 'Behind-the-scenes work: the project\'s internal docs now describe what the app does today. Nothing changes on screen.', es: 'Mejoras internas: los documentos internos del proyecto ahora describen lo que la aplicación hace hoy. No cambia nada en pantalla.' } },
    { version: '0.7.11', date: '2026-11-14', summary: null, lines: [],
      quiet: { en: 'Behind-the-scenes work: new internal rules for how changes are planned and reviewed. Nothing changes on screen.', es: 'Mejoras internas: nuevas reglas internas para planificar y revisar los cambios. No cambia nada en pantalla.' } }
  ],

  /** A line's text in the active language, escaped, with **x** in bold (like tHtml). */
  html(line) { return escapeHtml(line[State.lang] || line.en).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'); },
  /** The entries the page lists, newest first: the newest SHOW versions, plus any more from the same day as the
   *  last of them, so the last day shown is complete (#185). The unversioned entry (a branch) is left out. */
  shown() {
    const all = LatestChanges.entries.filter(e => e.version);
    let n = Math.min(LatestChanges.SHOW, all.length);
    while (n < all.length && all[n].date === all[n - 1].date) n++;
    return all.slice(0, n);
  },
  /** shown() grouped by date, newest day first: [{ date, entries }]. Entries are newest first, so equal dates sit together. */
  days() {
    const out = [];
    LatestChanges.shown().forEach(e => {
      const last = out[out.length - 1];
      if (last && last.date === e.date) last.entries.push(e); else out.push({ date: e.date, entries: [e] });
    });
    return out;
  },
  /** The unversioned entry, if any: this branch's own changes, titled "Preview of PR #N" in both languages. */
  preview() { return LatestChanges.entries.find(e => !e.version) || null; },
  /** The entry for a version, or null. */
  of(version) { return LatestChanges.entries.find(e => e.version === version) || null; },
  /** Today in Puerto Rico (AST, UTC−4, no daylight saving) as 'YYYY-MM-DD': the clock the entries are dated by. */
  todayPR(now) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Puerto_Rico', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now || new Date());
  },
  /** Whole days from one 'YYYY-MM-DD' to a later one. */
  daysBetween(from, to) { return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5); },
  /** The scorecards (#202): the newest released version and how many days ago it came out (0 when today, never below 0),
   *  and the lines tagged New or Improved, and Fixed, in every version released in the last WINDOW days, today included,
   *  also those past the versions the list shows. Removed lines, behind-the-scenes notes and a branch's preview don't count. */
  stats(now) {
    const today = LatestChanges.todayPR(now);
    const released = LatestChanges.entries.filter(e => e.version && e.date);
    const latest = released[0] || null;
    if (!latest) return null;
    const recent = released.filter(e => { const d = LatestChanges.daysBetween(e.date, today); return d >= 0 && d < LatestChanges.WINDOW; });
    const lines = recent.flatMap(e => e.lines);
    return {
      latest,
      daysAgo: Math.max(0, LatestChanges.daysBetween(latest.date, today)),
      newCount: lines.filter(l => l.tag === 'new').length,
      improvedCount: lines.filter(l => l.tag === 'improved').length,
      fixCount: lines.filter(l => l.tag === 'fixed').length
    };
  },
  /** The entry the tip card announces: the version in use; on a branch (whose version is still X.Y.Z) its own preview entry. */
  announced() { return LatestChanges.of(appVersion()) || LatestChanges.preview(); }
};
