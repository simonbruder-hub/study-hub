# Semesterplaner

Stundenplaner für die Module der Hochschule, im Study Hub unter `planer/` (lokal <http://localhost:5175/planer/>).
Die Stundenpläne kommen von der öffentlichen API des offiziellen [Modulplaners](https://modulplaner.technik.fhnw.ch).
Ein Nachbau von Studierenden, unabhängig von der Hochschule. Die Seite ist für Suchmaschinen gesperrt (`noindex`),
damit sie niemand für das Original hält.

Der Planer ist Vue 3 statt Preact und hat sein eigenes Design (Swiss und Wald). Mit dem Study Hub teilt er die Website,
das Manifest der PWA (Eintrag «Semesterplaner» im App-Menü) und den Service Worker, der seine Seite und seinen Code
vorab speichert. Oben links führt «Study Hub» (schmal ein Pfeil) zurück zur Startseite.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run dev` | Planer unter `/planer/`; holt die Stundenpläne live über den Proxy `/planer-api` (`vite.config.ts`) |
| `npm run planer:daten` | Stundenpläne als Dateien nach `web/public/planer/daten/`, für Build und Vorschau (nicht im Repo) |
| `npm run build`, `npm run preview` | Build mit beiden Seiten; der Planer liest dann die Dateien |
| `npm run typecheck` | prüft auch den Planer (`vue-tsc` mit `src/planer/tsconfig.json`) |
| `npm test` | Logik des Planers in `src/planer/domain/domain.test.ts` |
| `npm run test:e2e` | `tests/e2e/planer.spec.ts` mit erfundenen Stundenplänen |

## Immer die neusten Stundenpläne

Die API erlaubt keine Abrufe von fremden Seiten (kein CORS). Darum liegen die Stundenpläne als Dateien neben der Seite.
Zurzeit läuft der Study Hub nur lokal (Entscheid 09.12.2026 in `docs/AUFGABEN.md`): `npm run dev` holt die
Stundenpläne live über den Proxy, der stündliche Lauf unter Punkt 1 ruht, bis es wieder eine Website gibt.

1. **Stündlich abgeholt.** Der Workflow «GitHub Pages» läuft jede Stunde (Minute 17) und holt mit
   `scripts/planer-daten.mjs` die vier neusten Semester mit allen Versionen. Unveränderte Versionen übernimmt er von
   der laufenden Seite, nur neue fragt er bei der API an. Antwortet die API nicht, bleiben die Daten der laufenden
   Seite. Die Dateien landen nur in der Website, nie im Repo. Solange GitHub Pages aus ist, läuft der stündliche Lauf
   leer.
2. **Neue Version erkannt.** Jeder Plan merkt sich, gegen welche Version er zuletzt geprüft wurde. Gibt es eine neuere,
   vergleicht der Planer beide:
   - Ändert sich nichts an deinen Klassen, übernimmt er still (kurzer Hinweis).
   - Sonst erscheint ein Banner mit den Änderungen pro Klasse, also Zeit, Raum, Dozierende oder «entfällt», mit
     Ersatzklassen zum direkten Wechseln.
3. **Auch im offenen Tab.** Alle 15 Minuten und beim Zurückkehren in den Tab (nach mehr als 10 Minuten) fragt der
   Planer nach neuen Daten. Über den Knopf «prüfen» oben geht es sofort.
4. **Offline.** Ohne Netz nimmt der Planer den letzten Stand aus dem Browser. Oben steht, wie alt die Daten sind
   («Abgeholt vor 20 Min.»); nach drei Stunden ohne Aktualisierung wird der Punkt gelb.

### Regel für eigene Anpassungen

Nur zwei Dateien kennen das Format der API:

- `src/planer/data/dto.ts`: die Rohdaten, so wie die API sie liefert
- `src/planer/data/normalize.ts`: die Übersetzung in das eigene Datenmodell (`src/planer/domain/types.ts`)

Komponenten und Logik arbeiten nur mit dem eigenen Modell. Ändert die Hochschule ihre API, sind nur diese zwei Dateien
und `scripts/planer-daten.mjs` anzupassen. Pläne speichern Klassen als stabilen Schlüssel `Kürzel|Klasse`
(z. B. `aet2|2Ea`), nicht als interne Nummern, und überleben so neue Versionen.

## Aufbau

```text
web/planer/index.html       Seite; setzt Design und Hell/Dunkel vor dem ersten Bild
src/planer/
  main.ts, App.vue          Start und Rahmen; meldet den Service Worker des Study Hub an
  data/                     API und Dateien (api.ts), Cache, Normalisierung (einziger Ort mit Wissen über die API)
  domain/                   reine Logik ohne Vue: Überschneidungen, Kalender, Suche, Versionsvergleich, Teilen,
                            Kalender-Export (ICS), mit Unit-Tests (domain.test.ts)
  state/                    reaktive Stores: App-Zustand, Pläne, Einstellungen, Hinweise
  components/               Oberfläche
  styles/                   Designs (designs/), Struktur-Tokens, gemeinsame Bausteine
scripts/planer-daten.mjs    Stundenpläne holen (stündlich auf GitHub)
```

Alles bleibt im Browser: Pläne, Einstellungen und der letzte Datenstand liegen in `localStorage` unter
`studyhub.planer.*`, Links zum Teilen tragen den Plan in der Adresse (`planer/#s=...`), Exporte entstehen im Browser.

## Design

Zwei Designs, umschaltbar oben rechts unter «Design». Hell, dunkel oder automatisch stellst du daneben unter
«Darstellung» ein. Beide Einstellungen gelten nur für den Planer, der übrige Study Hub hat sein eigenes Aussehen.

### Swiss (Standard)

Zeitgenössischer Schweizer Grafikstil, redaktionell aufgebaut. Festgelegt in `src/planer/styles/designs/swiss.css`.

- **Keine Effekte:** keine Verläufe, kein Glow, kein Blur, keine Schatten. Radien 0 px.
- **Farben:** Weiss `#FFFFFF` und mattes Warmgrau `#F5F5F3` als Flächen, Anthrazit `#141414` für Text und Linien.
  Eine Signalfarbe `#D52B1E`, nur für Hauptaktionen, Konflikte, den aktiven Reiter und die aktuelle Version.
- **Linien statt Schatten:** 1 px `#DCDCDC` zwischen Einträgen, 1 px Anthrazit am Anfang einer Sektion.
- **Papierkorn:** SVG-Rauschen mit 3 % Deckkraft über allen Flächen, auch in Dialogen; im Druck ausgeblendet.
- **Schrift:** Inter Variable mit optischen Grössen, im Build enthalten (`@fontsource-variable/inter`, keine Anfragen
  an fremde Server). Grosse, linksbündige Titel, Tabellenziffern für Zeiten und Kennzahlen.
- **Raster:** Zwei Spalten (Plan und Module) laufen durch Kopfzeile, Statusleiste, Banner und Arbeitsfläche.
- **Keine Deko-Icons:** Nummerierung `01 02 03`, Pfeile als kleines SVG (`Arrow.vue`), Zeichen wie `+ − ×`.

### Wald

Angelehnt an den Aufbau des offiziellen Modulplaners, in Waldgrün und nach modernen Formregeln. Festgelegt in
`src/planer/styles/designs/wald.css`.

- **Aufbau:** dunkle Kopfleiste, gefüllte Termine, graue Kopfzeile im Kalender, runde Felder und Knöpfe, Dialoge mit
  Schatten. Keine Abschnittsnummern.
- **Farben:** Waldgrün `#2D6A4F` als einziger Akzent (Auswahl, Hauptaktionen, Termine), Kopfleiste `#173D2B`, Flächen
  Weiss und Graugrün `#F2F6F3`. Rot `#B42318` bleibt Konflikten und Fehlern vorbehalten.
- **Mittelpunkt-Regel (konzentrische Radien):** Liegt eine runde Form in einer anderen, teilen sich ihre Ecken denselben
  Mittelpunkt: Radius aussen = Radius innen + Abstand dazwischen. Knopf 8 px · Segmentgruppe 8 + 3 = 11 px ·
  Modulkarte 8 + 6 = 14 px · Dialog und Hinweiskarte 8 + 20 = 28 px. Umgekehrt: Plus-Knopf in der Klassenzeile
  8 − 4 = 4 px, Schliessen-Knopf im Dialog 28 − 12 = 16 px.
- **Ebenen statt Linien:** Module und Kennzahlen als Karten, Segmentgruppen als Wanne mit erhabenem aktivem Knopf,
  Dialoge und Meldungen mit weichem Schatten. Kein Papierkorn.
- **Hell und dunkel:** Nacht in tiefem Waldgrün statt Schwarz, Akzent heller. Alle Kontraste erfüllen WCAG AA (Werte im
  Kopf von `wald.css`).

### Weitere Designs hinzufügen

```text
src/planer/styles/
  tokens.css         Struktur für alle Designs: Abstände, Masse, Ebenen, Bewegung, Mittelpunkt-Regel
  designs/index.ts   Register der Designs
  designs/swiss.css  Swiss: Variablen für hell und dunkel
  designs/wald.css   Wald: Variablen für hell und dunkel, dazu Feinschliff
  base.css           Bausteine (Knöpfe, Felder, Tags ...), nur mit Variablen
```

Komponenten verwenden keine festen Farben, Schriften oder Radien, nur die Variablen des aktiven Designs. Das Design
steht als `data-design` auf `<html>`, das Farbschema als `data-scheme` (`light` oder `dark`). Ein kleines Skript in
`web/planer/index.html` setzt beides vor dem ersten Bild, damit nichts flackert.

| Gruppe | Variablen | Wofür |
|---|---|---|
| Flächen | `--bg` `--surface` `--surface-alt` `--tint` `--tint-strong` `--scrim` | Seite, Karten, Hover, Hintergrund hinter Dialogen |
| Textfarben | `--ink` `--ink-2` `--ink-3` `--ink-hover` `--on-ink` | Text in drei Stufen |
| Linien | `--rule` `--rule-strong` `--line-control` `--rule-w` | Trennlinien, Rahmen von Feldern |
| Akzent | `--accent` `--accent-hover` `--accent-text` `--on-accent` `--accent-tint` | Hauptaktionen, Auswahl, aktiver Reiter |
| Signal | `--signal` `--signal-hover` `--signal-text` `--on-signal` `--signal-tint` | Konflikte, Fehler |
| Gefüllt | `--fill` `--fill-hover` `--on-fill` | gedrückte Umschalter, starke Knöpfe |
| Knöpfe | `--button-bg` `--button-line` `--button-hover` `--button-active` `--toggle-line` | Standard-Knopf, Filter |
| Termine | `--ev-*` `--hatch` | Kalender |
| Formen | `--radius-max` `--radius-control` `--radius-tag` `--radius-mark` `--radius-event` `--inset-group` `--inset-card` `--inset-dialog` | Ecken nach der Mittelpunkt-Regel |
| Ebenen | `--shadow-raised` `--shadow-overlay` | Karten, Dialoge, Meldungen |
| Typografie | `--font-*` `--fw-*` `--fs-*` `--lh-*` `--track-*` | Schrift |
| Sonstiges | `--focus` `--grain` `--select-caret` | Fokusring, Papierkorn, Pfeil im Auswahlfeld |

**Mittelpunkt-Regel:** Ein Design setzt nur den innersten Radius (`--radius-control`) und die Innenabstände
(`--inset-group`, `--inset-card`, `--inset-dialog`). `tokens.css` rechnet daraus `--radius-group`, `--radius-card` und
`--radius-dialog`. `--radius-max: 0px` macht alles eckig (Swiss), `999px` lässt die Rechnung frei laufen (Wald).

**Feinschliff:** Was sich nicht über Variablen ausdrücken lässt, etwa Karten statt Trennlinien, steht am Ende der
Design-Datei. Jede Regel beginnt mit `:root[data-design="<id>"]`. Das hebt sie über die Stile der Komponenten (Vue
`scoped`), egal in welcher Reihenfolge die Dateien laden. Beispiele in `wald.css`.

1. `swiss.css` (eckig) oder `wald.css` (rund) kopieren, z. B. nach `designs/mono.css`.
2. In der neuen Datei den Selektor auf `[data-design="mono"]` ändern und die Werte anpassen. Alle Variablen müssen
   gesetzt sein, für hell und dunkel.
3. Optional Feinschliff ergänzen.
4. In `designs/index.ts` importieren und in `DESIGNS` eintragen: `{ id: "mono", name: "Mono", note: "..." }`.
5. Die Auswahl «Design» in der Statusleiste zeigt alle Einträge. Die Wahl bleibt in `localStorage`
   (`studyhub.planer.design`).
6. Optional farbige Module: Jede Modulkarte und jeder Termin setzt `--hue` (0 bis 360). Ein Design kann daraus Farben
   ableiten: `:root[data-design="mono"] .mod-color { --mod-bg: oklch(0.93 0.05 var(--hue)); }`. Swiss und Wald
   lassen Module bewusst einfarbig.

## Bedienung

- **Touch-Ziele** mindestens 44 × 44 px (Hinzufügen-Knöpfe, Reiter, Wochentage, Pfeil zum Study Hub).
- **Kein Schieberegler** für genaue Werte: Die Semesterwochen im Kalender-Export sind ein Stepper.
- **Downloads** zeigen Dateiname, Format und Grösse vor dem Klick, danach Erfolg mit Speicherort oder Fehler mit
  «Erneut versuchen».
- **Fehler vermeiden statt bestätigen:** Überschneidungen zeigt der Planer vor dem Hinzufügen (Vorschau im Kalender,
  Filter «Passt in meinen Plan»). Löschen und Wechseln lassen sich per Hinweis rückgängig machen.
- **Schrittweise Offenlegung:** Suche und zwei Schnellfilter sind sichtbar, alles Weitere steckt unter «Filter».
- **MSP:** Module mit Modulschlussprüfung tragen überall das Zeichen «MSP»: auf dem Termin im Wochenplan, in der
  Listenansicht, unter «Module im Plan» (unter dem Kalender, mit ECTS) und im Titel der Termine im Kalender-Export.
  Die Angabe kommt aus dem Modulkatalog (`marks` mit Wert 1).
- **Module ohne Termine:** Projekte, Thesis und andere Module ohne Termine im gewählten Semester stehen in der
  Modulsuche in der Gruppe «Ohne Termine», Projekte zuerst. Mit + kommen sie in den Plan: Sie zählen bei ECTS, Modulen
  und MSP und stehen unter «Module im Plan», aber nicht im Kalender. Feste Projektzeiten trägt man als «Eigener
  Termin» ein. Bei Filtern nach Tag, Tageszeit, Block, Sprache oder Konflikten bleibt die Gruppe leer. Gespeichert im
  Plan als `extras` (Kürzel), im Teilen-Link als Feld `x`; ältere Pläne und Links bleiben gültig.
- **Sortierung:** Die Modulliste lässt sich nach A bis Z oder nach Semester ordnen. Das Semester steht vorne im
  Klassenkürzel (`2Ea` ist das 2. Semester). Klassen ohne festes Semester, Kontext- und Mastermodule folgen am Schluss.
  Die Wahl bleibt gespeichert.
- **Barrierefreiheit:** native `<dialog>` (Fokusfalle, Esc), Kontraste nach WCAG AA in Hell und Dunkel, `aria-live`
  für Hinweise, beschriftete Termine im Kalender, Taste `/` für die Suche, `prefers-reduced-motion`.
- **Mobil:** Reiter unten (Stundenplan und Module), Dialoge als Blatt von unten.

## Herkunft

Die Muster der Klassenkürzel in `src/planer/data/normalize.ts` («bb» am Ende für berufsbegleitend, Ziffer mit «K»
am Anfang für Kontext, «eng» oder «KE» mit Buchstabe am Ende für englisch) hatte der erste Entwurf aus dem
Code des offiziellen Modulplaners übernommen, der unter AGPL-3.0-or-later steht. Es sind fünf kurze Regeln für die
Namen der Klassen, die sich auch an den Daten ablesen lassen. Ob das so bleibt oder `src/planer/` unter AGPL-3.0
kommt, ist offen (`docs/AUFGABEN.md`, «Offen»).
