/* EnergíaPR — latest-changes.js: what changed in each version, for the Latest changes page (#153).
 *
 * One entry per app version, newest first. Every pull request that changes the app adds its entry at the top
 * (CONTRIBUTING.md §7): `version` and `date` stay null on the branch and are set by the version commit just
 * before merging, with the CHANGELOG; `date` is that day in Puerto Rico (AST, UTC−4, no daylight saving).
 * The page lists only the versions with something visible, plus the version in use even when it has nothing visible,
 * so Live, Last update and the footer always show the same version (listed(), #253). It groups them by date and shows the
 * newest 15, plus any more from the 15th's day, so the last day is complete; the unversioned entry shows as
 * "Preview of PR #N" on a pull request's branch and must not reach master (tools/check_app.py).
 *
 * Fields: version ('0.10.2' or null), date ('YYYY-MM-DD' or null), lines (what the user notices; empty when
 * nothing visible changed: the page leaves it out unless it's the version in use, which shows the one general line,
 * "Maintenance and minor fixes. Nothing changes for you."; the footer's dot doesn't light for it, #196, #247, #253). tag: new | improved | fixed | removed.
 * Plain words, for the person using the app, in English and Spanish; no file names, no issue numbers. **x** is bold.
 */
'use strict';

const LatestChanges = {
  SHOW: 15,
  entries: [
    {
      version: null, date: null,
      lines: [
        { tag: 'fixed', en: 'On **Consumption**, **Highest** and **Lowest** now count the months read from the history printed on your bills, so they always match the tallest and shortest bars on the chart. The averages and the dates at the top count those months too.', es: 'En **Consumo**, **Más alto** y **Más bajo** ahora cuentan los meses leídos del historial impreso en tus facturas, así que siempre coinciden con las barras más alta y más baja de la gráfica. Los promedios y las fechas de arriba también cuentan esos meses.' },
        { tag: 'improved', en: 'The **AC season** shading on the **Consumption** chart is softer.', es: 'El sombreado de la **temporada de aire acondicionado** en la gráfica de **Consumo** es más suave.' }
      ]
    },
    {
      version: '1.2.0', date: '2026-12-06',
      lines: [
        { tag: 'new', en: 'Short tips on your first visit explain **Add bills**, **Explain**, your pages (on phones) or whose bills you are seeing (on a computer), and the settings, one at a time. Skip them whenever you like.', es: 'En tu primera visita, consejos cortos te explican **Añadir facturas**, **Explicar**, tus páginas (en el celular) o qué facturas estás viendo (en la computadora) y la configuración, uno a la vez. Sáltalos cuando quieras.' },
      ]
    },
    {
      version: '1.1.0', date: '2026-12-06',
      lines: [
        { tag: 'new', en: 'On phones, the pages are in a bar at the bottom of the screen, one tap away. The page you are on is in a dark circle.', es: 'En el celular, las páginas están en una barra abajo en la pantalla, a un toque. La página en la que estás está en un círculo oscuro.' },
        { tag: 'improved', en: 'On phones, **Explain**, **Add bills** and the settings are at the top, always in view, and the name EnergíaPR shows on every screen size.', es: 'En el celular, **Explicar**, **Añadir facturas** y la configuración están arriba, siempre a la vista, y el nombre EnergíaPR se ve en cualquier tamaño de pantalla.' },
        { tag: 'improved', en: 'On phones, a strip under the top bar says when you are looking at example bills, with a link to add yours.', es: 'En el celular, una franja debajo de la barra de arriba te dice cuando estás viendo facturas de ejemplo, con un enlace para añadir las tuyas.' }
      ]
    },
    {
      version: '1.0.0', date: '2026-12-06',
      lines: [
        { tag: 'new', en: '**EnergíaPR 1.0** is here: the first version open to everyone. Your bills still never leave this browser.', es: 'Llegó **EnergíaPR 1.0**: la primera versión abierta para todos. Tus facturas siguen sin salir de este navegador.' }
      ]
    },
    {
      version: '0.18.4', date: '2026-12-05',
      lines: []
    },
    {
      version: '0.18.3', date: '2026-12-03',
      lines: [
        { tag: 'improved', en: 'The footer link to the privacy pages now just reads **Privacy**.', es: 'El enlace del pie de página a las páginas de privacidad ahora solo dice **Privacidad**.' }
      ]
    },
    {
      version: '0.18.2', date: '2026-12-03',
      lines: [
        { tag: 'improved', en: 'On **Latest changes**, each change\u2019s text now sits under its tag and uses the full width on a computer too, like on a phone, so it\u2019s easier to read.', es: 'En **Últimos cambios**, el texto de cada cambio ahora va debajo de su etiqueta y usa todo el ancho también en la computadora, como en el celular, para que se lea más fácil.' }
      ]
    },
    {
      version: '0.18.1', date: '2026-12-01',
      lines: [
        { tag: 'improved', en: '**Latest changes** lists only the versions that change something you can see. The version in use always shows, so it matches the number at the bottom of the page.', es: '**Últimos cambios** muestra solo las versiones que cambian algo que puedes ver. La versión en uso siempre aparece, así que coincide con el número al final de la página.' }
      ]
    },
    {
      version: '0.18.0', date: '2026-12-01',
      lines: [
        { tag: 'improved', en: 'With nothing loaded, Home shows a close-up of an example bill under the welcome card. Point at **Never read**, **Turned into a code** or **Saved in this browser** (tap on a phone) to see which parts of the bill it means.', es: 'Sin facturas cargadas, Inicio muestra de cerca una factura de ejemplo debajo de la bienvenida. Pasa el cursor por **Nunca se lee**, **Se convierte en un código** o **Se guarda en este navegador** (o tócalas en el celular) para ver a qué partes de la factura se refiere.' }
      ]
    },
    {
      version: '0.17.0', date: '2026-12-01',
      lines: [
        { tag: 'new', en: 'In **Settings**, under **Your data**, a box called **In this browser right now** lists what is saved here: how many bills, the account code, the random code and the settings you chose. It never shows a figure from your bills.', es: 'En **Configuración**, debajo de **Tus datos**, un recuadro llamado **En este navegador ahora mismo** dice lo que se guarda aquí: cuántas facturas, el código de cuenta, el código al azar y la configuración que escogiste. Nunca muestra una cifra de tus facturas.' },
        { tag: 'improved', en: 'On **What do we read from a bill?**, the blue note now ends with **See what\u2019s saved →**, and the **Word guide** explains the **Random code**.', es: 'En **¿Qué leemos de una factura?**, la nota azul ahora termina con **Mira qué se guarda →**, y la **Guía de palabras** explica el **Código al azar**.' }
      ]
    },
    {
      version: '0.16.1', date: '2026-11-27',
      lines: [
        { tag: 'fixed', en: 'On a phone, the **Last 24 bills** chart on **Home** now opens at your newest bill. Scroll left to see older ones.', es: 'En el celular, la gráfica **Últimas 24 facturas** en **Inicio** ahora abre en tu factura más reciente. Desliza a la izquierda para ver las anteriores.' },
        { tag: 'improved', en: 'On a phone, the charts on **Home** and **Consumption** stay where you scrolled them when you turn **Explain** on or off or change the language.', es: 'En el celular, las gráficas de **Inicio** y **Consumo** se quedan donde las deslizaste cuando prendes o apagas **Explicar** o cambias el idioma.' }
      ]
    },
    {
      version: '0.16.0', date: '2026-11-27',
      lines: [
        { tag: 'new', en: 'Three **privacy pages**, from Settings → Privacy: what we read from a bill, how and where we use it, and where it is kept.', es: 'Tres **páginas de privacidad**, desde Configuración → Privacidad: qué leemos de una factura, cómo y dónde lo usamos, y dónde se guarda.' },
        { tag: 'new', en: 'The footer links to **What we use from a bill**.', es: 'El pie de página tiene un enlace a **Qué usamos de una factura**.' }
      ]
    },
    {
      version: '0.15.2', date: '2026-11-26',
      lines: []
    },
    {
      version: '0.15.1', date: '2026-11-26',
      lines: []
    },
    {
      version: '0.15.0', date: '2026-11-24',
      lines: [
        { tag: 'new', en: 'On **Home**, under **Show all bills**, an **Edit** button next to each of your bills lets you fix a figure on that bill, and go back to what the bill says whenever you want.', es: 'En **Inicio**, debajo de **Ver todas las facturas**, un botón **Editar** al lado de cada una de tus facturas te deja corregir una cifra de esa factura, y volver a lo que dice la factura cuando quieras.' },
        { tag: 'improved', en: 'To delete one bill, open it with **Edit** and choose **Delete this bill** at the bottom. The trash can is no longer in the table.', es: 'Para borrar una factura, ábrela con **Editar** y escoge **Borrar esta factura** al final. El zafacón ya no está en la tabla.' }
      ]
    },
    {
      version: '0.14.0', date: '2026-11-24',
      lines: [
        { tag: 'new', en: 'On **Home**, under **Show all bills**, a trash can next to each of your bills deletes that one bill, after asking.', es: 'En **Inicio**, debajo de **Ver todas las facturas**, un zafacón al lado de cada una de tus facturas borra solo esa factura, después de preguntarte.' }
      ]
    },
    {
      version: '0.13.5', date: '2026-11-24',
      lines: [
        { tag: 'fixed', en: 'The browser tab, your bookmarks and your phone\'s home screen now show the EnergíaPR logo instead of a blank icon.', es: 'La pestaña del navegador, tus marcadores y la pantalla de inicio de tu celular ahora muestran el logo de EnergíaPR en vez de un ícono en blanco.' }
      ]
    },
    {
      version: '0.13.4', date: '2026-11-24',
      lines: []
    },
    {
      version: '0.13.3', date: '2026-11-23',
      lines: [
        { tag: 'improved', en: 'On **Latest changes**, each version\'s number now sits on the right, and the version in use says **Live**. Every line\'s text starts in the same place.', es: 'En **Últimos cambios**, el número de cada versión ahora está a la derecha, y la versión en uso dice **En vivo**. El texto de cada línea empieza en el mismo sitio.' },
        { tag: 'improved', en: '**New** now shows sparkles instead of a star.', es: '**Nuevo** ahora muestra unos destellos en vez de una estrella.' }
      ]
    },
    {
      version: '0.13.2', date: '2026-11-23',
      lines: []
    },
    {
      version: '0.13.1', date: '2026-11-23',
      lines: [
        { tag: 'fixed', en: 'A bill already on the review page isn\'t listed again when you pick its PDF a second time, and a message says so.', es: 'Una factura que ya está en la página de revisión no se repite cuando escoges su PDF otra vez, y un mensaje te lo dice.' }
      ]
    },
    {
      version: '0.13.0', date: '2026-11-22',
      lines: [
        { tag: 'new', en: 'At the top of **Latest changes**, four cards: when the app was last updated, and how many new things, improvements and fixes came out in the last days listed below.', es: 'Arriba en **Últimos cambios**, cuatro tarjetas: cuándo se actualizó la aplicación por última vez y cuántas novedades, mejoras y arreglos salieron en los últimos días de la lista.' },
        { tag: 'improved', en: 'The version in use is marked with a green dot. Point at it or tap it to see “Current version (live)”.', es: 'La versión en uso tiene un punto verde. Pasa el cursor por encima o tócalo para ver «Versión actual (en vivo)».' }
      ]
    },
    {
      version: '0.12.6', date: '2026-11-22',
      lines: [
        { tag: 'improved', en: 'On phones, the numbers at the top of **Home**, **Consumption** and **Readings** take less room, so the charts show sooner.', es: 'En el celular, los números arriba en **Inicio**, **Consumo** y **Lecturas** ocupan menos espacio, así que las gráficas se ven antes.' }
      ]
    },
    {
      version: '0.12.5', date: '2026-11-22',
      lines: [
        { tag: 'improved', en: 'On this page, **Fixed** now shows a wrench and **Removed** a trash can, and every tag’s icon sits in the middle of the tag.', es: 'En esta página, **Arreglado** ahora tiene una llave inglesa y **Eliminado** un zafacón, y el ícono de cada etiqueta queda en el centro.' },
        { tag: 'improved', en: 'Clearer words for an older change in this list.', es: 'Palabras más claras para un cambio anterior de esta lista.' }
      ]
    },
    {
      version: '0.12.4', date: '2026-11-22',
      lines: [
        { tag: 'improved', en: 'In **Settings → Privacy** and a few messages, the wording now says what is really kept: only the numbers read from your bills, in this browser. The PDFs are discarded.', es: 'En **Configuración → Privacidad** y en algunos mensajes, ahora se dice lo que de verdad se guarda: solo los números que se leen de tus facturas, en este navegador. Los PDF se descartan.' }
      ]
    },
    {
      version: '0.12.3', date: '2026-11-22',
      lines: [
        { tag: 'improved', en: 'The blue dot next to **Latest changes** now shows only when there is something new you can see, not for behind-the-scenes work.', es: 'El punto azul junto a **Últimos cambios** ahora sale solo cuando hay algo nuevo que puedes ver, no por mejoras internas.' },
        { tag: 'removed', en: 'The small card that popped up over the footer after an update. The blue dot is enough.', es: 'La tarjetita que salía sobre el pie de página después de una actualización. Basta con el punto azul.' }
      ]
    },
    {
      version: '0.12.2', date: '2026-11-22',
      lines: []
    },
    {
      version: '0.12.1', date: '2026-11-22',
      lines: [
        { tag: 'improved', en: 'The **Consumption** tab has a new icon: a plug instead of a light bulb, so it no longer looks like the **Explain** button next to it. Explain keeps its bulb.', es: 'La pestaña **Consumo** tiene un ícono nuevo: un enchufe en vez de un bombillo, para que no se confunda con el botón **Explicar** que tiene al lado. Explicar sigue con su bombillo.' }
      ]
    },
    {
      version: '0.12.0', date: '2026-11-21',
      lines: [
        { tag: 'new', en: 'The **Word guide** can be searched: tap the magnifier next to its title and type a few letters. The list shows only the words that match, with the letters you typed highlighted. Capitals and accents don’t matter.', es: 'Ahora puedes buscar en la **Guía de palabras**: toca la lupa junto al título y escribe unas letras. La lista muestra solo las palabras que coinciden, con las letras que escribiste resaltadas. No importan las mayúsculas ni los acentos.' }
      ]
    },
    {
      version: '0.11.5', date: '2026-11-21',
      lines: [
        { tag: 'new', en: 'For the holidays, the logo at the top has a small Christmas tree beside it in **December** and **January**. In February it goes back to the usual logo by itself.', es: 'Para las Navidades, el logo de arriba tiene un arbolito de Navidad al lado en **diciembre** y **enero**. En febrero vuelve solo al logo de siempre.' }
      ]
    },
    {
      version: '0.11.4', date: '2026-11-21',
      lines: [
        { tag: 'improved', en: "**What's new** is now **Latest changes**, in the footer and on the page.", es: '**Qué es nuevo** ahora se llama **Últimos cambios**, en el pie de página y en la página.' },
        { tag: 'improved', en: "**Latest changes** groups versions by the day they came out: the date first, then every version from that day.", es: '**Últimos cambios** agrupa las versiones por el día en que salieron: primero la fecha y después todas las versiones de ese día.' }
      ]
    },
    {
      version: '0.11.3', date: '2026-11-21',
      lines: [
        { tag: 'fixed', en: 'The **+** on **Add bills** sat a little off its words on the welcome card, and on both buttons when zoomed in. It is now centred, from normal size up to 500 %.', es: 'El **+** de **Añadir facturas** quedaba un poco desalineado con sus palabras en la bienvenida, y en ambos botones al ampliar. Ahora queda centrado, desde el tamaño normal hasta 500 %.' }
      ]
    },
    {
      version: '0.11.2', date: '2026-11-20',
      lines: [
        { tag: 'fixed', en: 'In Settings, **Load example bills** shows only while nothing is saved, so it can no longer replace your own bills.', es: 'En Configuración, **Cargar facturas de ejemplo** solo aparece cuando no hay nada guardado, así que ya no puede reemplazar tus facturas.' }
      ]
    },
    {
      version: '0.11.1', date: '2026-11-20',
      lines: [
        { tag: 'fixed', en: 'The **+** on **Add bills** now lines up with its words.', es: 'El **+** de **Añadir facturas** ahora queda alineado con sus palabras.' }
      ]
    },
    {
      version: '0.11.0', date: '2026-11-20',
      lines: [
        { tag: 'new', en: "A **What's new** page, opened from the footer next to the version. It lists what changed in the last 15 versions.", es: 'Una página **Qué es nuevo**, que abres desde el pie de página al lado de la versión. Muestra lo que cambió en las últimas 15 versiones.' },
        { tag: 'new', en: 'After each update, a blue dot and a short note point you to it once.', es: 'Después de cada actualización, un punto azul y una nota corta te llevan a ella una sola vez.' }
      ]
    },
    {
      version: '0.10.9', date: '2026-11-20',
      lines: [
        { tag: 'new', en: 'A note above **Add** says only the numbers on the page are kept in this browser, and the PDFs are discarded.', es: 'Una nota encima de **Añadir** dice que solo se guardan en este navegador los números de la página, y que los PDF se descartan.' },
        { tag: 'improved', en: 'The review page\'s button now says **Add N bills**, and the messages after it say added.', es: 'El botón de la página de revisión ahora dice **Añadir N facturas**, y los mensajes después dicen añadidas.' }
      ]
    },
    {
      version: '0.10.8', date: '2026-11-19',
      lines: [
        { tag: 'new', en: 'Example bills also come as PDFs, so you can try **Add bills** and the review page without a bill of your own.', es: 'Las facturas de ejemplo también vienen en PDF, así que puedes probar **Añadir facturas** y la página de revisión sin una factura tuya.' },
        { tag: 'improved', en: 'Every example bill now shows a full 13-month history.', es: 'Cada factura de ejemplo ahora muestra un historial completo de 13 meses.' }
      ]
    },
    {
      version: '0.10.7', date: '2026-11-19',
      lines: [
        { tag: 'fixed', en: 'With only one bill, Readings says it in one sentence instead of "1 of your 1 bills".', es: 'Con una sola factura, Lecturas lo dice en una oración en vez de "1 de tus 1 facturas".' }
      ]
    },
    {
      version: '0.10.6', date: '2026-11-19',
      lines: [
        { tag: 'fixed', en: '**Erase data** keeps the language you were using.', es: '**Borrar datos** mantiene el idioma que estabas usando.' },
        { tag: 'fixed', en: 'If erasing fails, your language and Explain setting stay as they were.', es: 'Si no se puede borrar, tu idioma y Explicar se quedan como estaban.' },
        { tag: 'fixed', en: 'Other open tabs of the app also show that your data was erased.', es: 'Las otras pestañas abiertas de la aplicación también muestran que se borraron tus datos.' }
      ]
    },
    {
      version: '0.10.5', date: '2026-11-19',
      lines: [
        { tag: 'improved', en: '**Explain** and **Add bills** are round buttons in the header, Explain first.', es: '**Explicar** y **Añadir facturas** son botones redondos en el encabezado, Explicar primero.' },
        { tag: 'improved', en: 'When Explain is on, only the bulb lights up.', es: 'Cuando Explicar está prendido, solo se enciende el bombillo.' }
      ]
    },
    {
      version: '0.10.4', date: '2026-11-19',
      lines: [
        { tag: 'improved', en: '**Add bills** stays the blue button, even once your bills are loaded.', es: '**Añadir facturas** sigue siendo el botón azul, aunque ya tengas facturas.' }
      ]
    },
    {
      version: '0.10.3', date: '2026-11-19',
      lines: [
        { tag: 'improved', en: "Example bills follow LUMA's billing periods: each one starts the day the previous one was read.", es: 'Las facturas de ejemplo siguen los periodos de facturación de LUMA: cada una empieza el día en que se leyó la anterior.' }
      ]
    },
    {
      version: '0.10.2', date: '2026-11-19',
      lines: [
        { tag: 'improved', en: "**Clear everything** is now **Erase data**, in red, so it's clear what it removes.", es: '**Borrar todo** ahora se llama **Borrar datos** y está en rojo, para que quede claro qué borra.' }
      ]
    },
    {
      version: '0.10.1', date: '2026-11-19',
      lines: [
        { tag: 'fixed', en: 'The app opens even with an ad blocker on.', es: 'La aplicación abre aunque tengas un bloqueador de anuncios.' },
        { tag: 'improved', en: "If part of the app doesn't load, a message says what to do instead of a blank page.", es: 'Si una parte de la aplicación no carga, un mensaje te dice qué hacer en vez de dejar la página en blanco.' }
      ]
    },
    {
      version: '0.10.0', date: '2026-11-18',
      lines: [
        { tag: 'new', en: 'Add one bill and see a whole year. We now read the 13-month history printed on your bill.', es: 'Con una sola factura ya ves un año completo. Ahora leemos el historial de 13 meses que viene impreso en tu factura.' }
      ]
    },
    {
      version: '0.9.0', date: '2026-11-18',
      lines: [
        { tag: 'removed', en: 'The **Export** button in Settings. Add your bill(s) again as PDF.', es: 'El botón **Exportar** en Configuración. Vuelve a añadir tu(s) factura(s) en PDF.' },
        { tag: 'improved', en: "If you pick a file that isn't a PDF, we tell you which one.", es: 'Si escoges un archivo que no es PDF, te decimos cuál.' }
      ]
    },
    { version: '0.8.3', date: '2026-11-18', lines: [] },
    {
      version: '0.8.2', date: '2026-11-18',
      lines: [
        { tag: 'fixed', en: 'Settings no longer jumps when you switch Explain on or off.', es: 'Configuración ya no se mueve cuando prendes o apagas Explicar.' }
      ]
    },
    { version: '0.8.1', date: '2026-11-18', lines: [] },
    {
      version: '0.8.0', date: '2026-11-18',
      lines: [
        { tag: 'new', en: 'An **Explain** button in the header. Turn it on to see what each chart means.', es: 'Un botón **Explicar** en el encabezado. Préndelo para ver qué quiere decir cada gráfica.' },
        { tag: 'new', en: 'A **Word guide** for the words on your bill. Find it in the gear menu.', es: 'Una **Guía de palabras** para los términos de tu factura. Está en el menú del engranaje.' },
        { tag: 'improved', en: 'Language and Settings moved into the gear menu.', es: 'El idioma y Configuración ahora están en el menú del engranaje.' }
      ]
    },
    {
      version: '0.7.16', date: '2026-11-18',
      lines: [
        { tag: 'improved', en: "On phones, the tag that says whose bills you're seeing stays in view.", es: 'En el celular, la etiqueta que dice de quién son las facturas siempre se ve.' },
        { tag: 'improved', en: 'Tap that tag to see how many bills are loaded.', es: 'Toca esa etiqueta para ver cuántas facturas hay.' },
        { tag: 'fixed', en: "The phone menu closes when you tap the page you're already on.", es: 'El menú del celular se cierra cuando tocas la página en la que ya estás.' }
      ]
    },
    {
      version: '0.7.15', date: '2026-11-17',
      lines: [
        { tag: 'fixed', en: 'Numbers on phone chart bars no longer run together.', es: 'Los números de las barras en las gráficas del celular ya no se montan uno encima del otro.' }
      ]
    },
    { version: '0.7.14', date: '2026-11-17', lines: [] },
    {
      version: '0.7.13', date: '2026-11-15',
      lines: [
        { tag: 'improved', en: 'The **kWh a day, by month** chart now shows one bar per bill, oldest to newest, with the year under the first bar and each January.', es: 'La gráfica **kWh al día, por mes** ahora muestra una barra por factura, de la más vieja a la más nueva, con el año debajo de la primera barra y de cada enero.' },
        { tag: 'fixed', en: 'Bills from across New Year no longer show up out of order.', es: 'Las facturas de fin y principio de año ya no salen en desorden.' },
        { tag: 'fixed', en: 'The highlighted bar is always the same bill as the **Highest** number above the chart.', es: 'La barra resaltada siempre es la misma factura que el número **Más alto** de arriba.' }
      ]
    },
    { version: '0.7.12', date: '2026-11-15', lines: [] },
    { version: '0.7.11', date: '2026-11-14', lines: [] }
  ],

  /** A line's text in the active language, escaped, with **x** in bold (like tHtml). */
  html(line) { return escapeHtml(line[State.lang] || line.en).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'); },
  /** True for a released version (version and date) the page can list (#253): one with something visible, or the version in use (`data-version`),
   *  which shows with Live and the general line even when nothing visible changed, so Live, the Last update card and the
   *  footer always show the same version. Once a newer version is in use, a behind-the-scenes one drops out. */
  listed(e) { return !!e.version && !!e.date && (e.lines.length > 0 || e.version === appVersion()); },
  /** The entries the page lists (listed()), newest first: the newest SHOW of them, plus any more from the same day as
   *  the last of them, so the last day shown is complete (#185). The unversioned entry (a branch) is left out. */
  shown() {
    const all = LatestChanges.entries.filter(LatestChanges.listed);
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
  /** The scorecards (#202): the version in use when the page lists it (#253; else the newest version listed, as on a
   *  branch) and how many days ago it came out (0 when today, never below 0), the lines tagged New, Improved and Fixed in the versions the page lists
   *  (shown()), so every number can be found by scrolling, and how many dates those versions span (days(), the date
   *  headings below the cards). Removed lines and a branch's preview don't count. */
  stats(now) {
    const today = LatestChanges.todayPR(now);
    const listed = LatestChanges.shown();
    const latest = listed.find(e => e.version === appVersion()) || listed[0] || null;
    if (!latest) return null;
    const lines = listed.flatMap(e => e.lines);
    return {
      latest,
      daysAgo: Math.max(0, LatestChanges.daysBetween(latest.date, today)),
      newCount: lines.filter(l => l.tag === 'new').length,
      improvedCount: lines.filter(l => l.tag === 'improved').length,
      fixCount: lines.filter(l => l.tag === 'fixed').length,
      dayCount: LatestChanges.days().length
    };
  },
  /** True when a version the person hasn't seen has something visible (#196): an entry with lines, from the one in use (on a
   *  branch, whose version is still X.Y.Z, its own preview entry) down to, but not including, `seen`, the version last seen.
   *  No seen version, or one not in the list (an older one, or a branch's pr#N): every entry from the one in use down.
   *  A seen version newer than the one in use (a rollback, a cached page): nothing unseen, so no dot. */
  visibleSince(seen) {
    const all = LatestChanges.entries;
    const current = LatestChanges.of(appVersion()) || LatestChanges.preview();
    const from = current ? all.indexOf(current) : 0;
    let to = seen == null ? -1 : all.findIndex(e => e.version === seen);
    if (to >= 0 && to < from) return false;
    if (to < 0) to = all.length;
    return all.slice(from, to).some(e => e.lines.length > 0);
  }
};
