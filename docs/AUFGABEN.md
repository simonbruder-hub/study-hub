# Aufgaben und Entscheide (Übergabe zwischen Chats)

Neuer Chat: «Mach Aufgabe N aus docs/AUFGABEN.md.» Ein Chat pro Aufgabe. Arbeitsweise, Befehle und Stolpersteine
stehen in `CLAUDE.md` (lädt automatisch).

## Stand

Die Ablage (Aufgabe 2) und das Formelbuch (Aufgabe 3) sind gebaut. Das Formelbuch hat 24 Knoten zu Gleichstrom,
Schaltvorgängen, Wechselstrom und Wärmelehre, dazu Explorer, Knotenseiten und Formelsammlungen zum Drucken. Das
Repo ist privat, der Study Hub läuft vorerst nur lokal (`npm run dev`, Entscheid 09.12.2026); Supabase ist noch nicht
eingerichtet. Der Semesterplaner (Aufgabe 14) ist als eigene Seite `planer/` eingebunden und holt die Stundenpläne
lokal live über einen Proxy.
Als Nächstes die Punkte unter «Offen».

## Entscheide

- 28.10.2026: Eigenständiges Projekt, unabhängig von den Apps im Repo `simonbruder-hub/apps`. Arbeitsname
  **study-hub**. Repo und Website öffentlich (GitHub Pages); ein Studentenprojekt, vorerst für Simon selbst und als
  Erfahrungssammlung. Bei Weiterführung eventuell privat.
- 28.10.2026: Das **Lernlabor** (heute `apps/lernlabor/`, Schaltungsbaukasten mit eigenem Simulator, Theorie und
  Aufgaben) zieht in den Study Hub um und ersetzt dort Falstad.
- 28.10.2026: Vorlagen der Dozenten sind die Grundlage für die Theorie, werden aber in eigenen Worten und im eigenen
  Standard neu geschrieben. Originale, Altklausuren und fremde PDFs kommen nicht ins öffentliche Repo.
- 28.10.2026: Vorgehen: zuerst ein paar Themen, dann Experten vorlegen und anpassen.
- 28.10.2026 (Aufgabe 1): Formel-Knoten als Markdown-Dateien mit YAML-Kopf, eine Datei pro Knoten unter
  `inhalt/knoten/<thema>/<id>.md`. Grössen, Themen, Module und Analogien je einmal in einer YAML-Datei. Die CI prüft
  alles (`npm run inhalt`). Datenmodell, Tresor und Frontend: `docs/ARCHITEKTUR.md`.
- 28.10.2026 (Aufgabe 1): Druck im Browser mit KaTeX und CSS `@media print`, später ein Export als `.tex` für
  Overleaf.
- 28.10.2026 (Aufgabe 1): Erste Themen Gleichstrom, Wechselstrom und Schaltvorgänge, für die Analogien die
  Wärmelehre (Wärmewiderstand wie Ohm, Erwärmung wie RC-Laden).
- 28.10.2026 (Aufgabe 1): Tresor mit Login über die Hochschul-Mail und Freischaltung durch Simon, eigenes
  Supabase-Projekt. Formelbuch und Prüfungs-Modus bleiben ohne Login offen. (Die Freischaltung pro Person ist durch
  die Neuplanung unten ersetzt.)
- 28.10.2026 (Aufgabe 1): Simulationen mit Werkzeug-Feld (`lernlabor`, `python`, `falstad`, `plecs`, `simulink`),
  die Werkzeuge pro Modul stehen in `inhalt/module.yaml`.
- 28.10.2026 (Neuplanung nach Aufgabe 1): Projekt vorerst eingeschränkt. Zuerst die **Ablage** für
  Formelsammlungen, Probeprüfungen und alte Prüfungen von Alumni, danach das Formelbuch. Den bisherigen Ordner führt
  seit mehreren Semestern niemand mehr, und er passt nicht zum neuen Studienplan, darum ein Neustart.
- 28.10.2026 (Neuplanung): Eine Ablage für mehrere Studiengänge, geordnet nach Studiengang, Semester, Modul und
  Dokument. Ein Modul kann zu mehreren Studiengängen gehören. Unterrichtsunterlagen gehören nicht in die Ablage.
- 28.10.2026 (Neuplanung): Die Ablage ist von Studierenden für Studierende, unabhängig von der Studiengangleitung. Sie
  soll helfen, Wissen weiterzugeben: Die Probeprüfungen der Dozenten sind oft zu einfach, mit alten Prüfungen lernt
  man auf dem richtigen Niveau.
- 28.10.2026 (Neuplanung): Sehen und Hochladen mit Login über die Mail-Adresse für Studierende der Hochschule, ohne
  Freischaltung pro Person. Moderiert werden die Dokumente: Freigabe vorerst nur durch Simon, eine Moderation pro
  Studiengang ist im Datenmodell vorgesehen.
- 28.10.2026 (Neuplanung): Alumni ohne Hochschul-Mail schicken ihre Prüfungen an Simon, Simon lädt sie mit der Quelle
  «Alumni, Abschlussjahr» hoch.
- 28.10.2026 (Neuplanung): Prüfungen aus dem alten Studienplan hängen am passenden Modul des neuen Plans, mit dem
  Vermerk «alter Studienplan, Modul X».
- 28.10.2026 (Neuplanung): Die Vorlagen der Dozenten will Simon stark anpassen. Sie kommen erst mit dem Formelbuch
  (Aufgabe 3).
- 28.10.2026 (Aufgabe 2): Studiengänge und Module als Tabellen in Supabase, gepflegt in der App unter «Studienplan»,
  auch von der Moderation eines Studiengangs. `inhalt/module.yaml` bleibt vorerst für das Formelbuch (Abgleich in
  Aufgabe 3).
- 28.10.2026 (Aufgabe 2): Studierende schätzen Probeprüfungen ein: viel leichter bis viel schwerer als die echte
  Prüfung, eine Stimme pro Person, die Ablage zeigt die Verteilung.
- 28.10.2026 (Aufgabe 2): Lösungen sind eigene Dokumente (Typ «Lösung», «offiziell» oder «von Studierenden»), an eine
  Prüfung oder Probeprüfung gehängt, auch später und von jemand anderem. Dazu das Häkchen «Lösung im selben PDF».
- 28.10.2026 (Aufgabe 2): Wer hochgeladen hat, sieht nur die Moderation. Alle sehen die Quelle: Verfasser, Semester,
  bereitgestellt von Studierenden oder Alumni (mit Abschlussjahr).
- 28.10.2026 (Aufgabe 2): Rate-Limit pro Person, gezählt in verschiedenen Dokumenten: ansehen 60 pro Stunde und 200 pro
  Tag, herunterladen 10 pro Stunde und 30 pro Tag; schon geöffnete gehen immer. Entfernte Dateien können nicht wieder
  hochgeladen werden.
- 28.10.2026 (Aufgabe 2): PDF.js 6 statt 5 (Sicherheitslücke in 5.x beim Öffnen präparierter PDFs). Geschützte PDFs
  lehnt das Hochladen ab, weil pdf-lib sie nicht mit dem Wasserzeichen versehen kann.
- 29.10.2026: Projektpflege: `CLAUDE.md` mit Arbeitsweise, Befehlen und Stolpersteinen, damit ein neuer Chat nicht die
  ganze Doku lesen muss; kürzerer Startsatz; erledigte Aufgaben nur noch als eine Zeile. Dependabot öffnet einmal im
  Monat einen PR mit Updates (mergen, wenn die CI grün ist).
- 03.11.2026 (Aufgabe 3): Text der Knoten als Teilmenge von MyST wie in Jupyter Book: Hinweise, aufklappbare
  Lösungen, Tabs, nummerierte Formeln und Links auf Knoten. Blöcke aus Vorlagen lassen sich übernehmen, was nicht
  unterstützt ist, stoppt die CI. Übersicht und Vorlage in `docs/INHALTE.md`.
- 03.11.2026 (Aufgabe 3): Eigener Standard für den Text, kompakt: Einleitung, Herleitung (optional), Gültigkeit,
  Beispiel mit aufklappbarer Lösung, Typische Fehler und Übungen (optional), in dieser Reihenfolge. Die CI prüft ihn.
- 03.11.2026 (Aufgabe 3): Die ersten 24 Knoten hat Claude aus Fachwissen geschrieben, ohne Vorlagen der Dozenten.
  Simon vergleicht sie mit den Vorlagen, danach kommen die Experten.
- 03.11.2026 (Aufgabe 3): Module im Formelbuch mit denselben Kürzeln wie in der Ablage. `inhalt/module.yaml` hat nur
  Module mit Formeln; Name und Semester pflegt die Ablage, der Studienplan zeigt fehlende Kürzel an.
- 03.11.2026 (Aufgabe 3): Formeln und Text schon beim Build als HTML (KaTeX, markdown-it), im Browser nur CSS und
  Schriften. Sinusgrössen mit dem Cosinus als Bezug, komplexe Zeiger als Effektivwertzeiger (mit Experten prüfen).
- 09.12.2026 (Aufgabe 14): Der **Semesterplaner** (Nachbau des Modulplaners der Hochschule, bisher ein privates Projekt
  von Simon) kommt öffentlich in den Study Hub, als eigene Seite `planer/` mit den Designs Swiss und Wald. Jede App im
  Study Hub darf ihr eigenes Design haben.
- 09.12.2026 (Aufgabe 14): Der Semesterplaner bleibt in Vue 3, als Ausnahme zum Stack mit Preact: eigene Seite, eigenes
  Paket, die übrigen Seiten laden kein Vue. Gemeinsam sind Website, Manifest (Eintrag im App-Menü) und Service Worker.
- 09.12.2026 (Aufgabe 14): Die Stundenpläne kommen von der öffentlichen Modulplaner-API. Sie erlaubt keine Abrufe von
  fremden Seiten, darum holt der Workflow «GitHub Pages» sie stündlich und legt sie als Dateien in die Website
  (`planer/daten/`), nie ins Repo. Unveränderte Versionen übernimmt er von der laufenden Seite.
- 09.12.2026 (Aufgabe 14): Die Seite des Semesterplaners hat `noindex`, damit ihn in Suchmaschinen niemand für den
  offiziellen Modulplaner hält.
- 09.12.2026: Das Repo wird **privat**, der Study Hub läuft vorerst nur lokal (`npm run dev`), ohne Website. Das
  ersetzt «Repo und Website öffentlich» vom 28.10.2026. Der Workflow «GitHub Pages» bleibt unter Actions abgeschaltet:
  Bei privaten Repos zählt jeder Lauf als Actions-Minuten, und GitHub Pages gibt es für private Repos erst mit GitHub
  Pro (die Seite wäre auch dann öffentlich).
- 09.12.2026 (Aufgabe 15): Im Semesterplaner trägt jedes Modul mit Modulschlussprüfung das Zeichen «MSP»: auf dem
  Termin im Wochenplan, in der Listenansicht, unter «Module im Plan» und im Titel der Termine im Kalender-Export.
- 09.12.2026 (Aufgabe 15): Module ohne Termine im gewählten Semester (Projekte, Thesis, alle Module des
  Studiengangs aus dem Katalog) lassen sich in den Plan nehmen. Sie zählen bei ECTS, Modulen und MSP, stehen aber
  nicht im Kalender; feste Projektzeiten sind ein «Eigener Termin».

## Offen

1. Website und Branch-Schutz ruhen, solange das Repo privat ist (Entscheid 09.12.2026). Für eine Website: Repo wieder
   öffentlich, Settings, Pages, Source «GitHub Actions», unter Actions den Workflow «GitHub Pages» wieder einschalten
   und einmal von Hand starten; danach läuft er stündlich und holt die Stundenpläne für den Semesterplaner. Schutz für
   `main` (mergen nur mit grüner CI) unter Settings, Branches gibt es für private Repos erst mit GitHub Pro.
2. Supabase einrichten (`supabase/README.md`): Projekt, Schema, Mail-Domain der Studierenden in `allowed_logins`,
   Code-Mails, Auth Hook, eigener Mail-Versand (SMTP), GitHub-Variablen `VITE_SUPABASE_URL` und
   `VITE_SUPABASE_ANON_KEY`. Danach mit echten Konten testen: Login, Hochladen, Freigabe, Ansicht, Melden. Die
   Anbindung an Supabase ist bisher nur gegen die Datenbank-Regeln geprüft.
3. Studiengänge und Module des neuen Studienplans: nach der Einrichtung in der App unter «Studienplan» eintragen.
4. Welche Module brauchen welches Simulationswerkzeug? (Aufgabe 5)
5. Formelbuch: die 24 Knoten mit den Vorlagen der Dozenten vergleichen, dann Experten zeigen (Website oder
   `npm run dev`). Rückmeldungen als neue Aufgabe.
6. Modul-Kürzel in `inhalt/module.yaml` (vorerst `ETG1`, `ETG2`, `LEL` aus der Demo) an die echten im Studienplan
   anpassen.
7. Semesterplaner: Die Muster der Klassenkürzel in `src/planer/data/normalize.ts` (berufsbegleitend, englisch,
   Kontext) hatte der erste Entwurf aus dem offiziellen Modulplaner übernommen, dessen Code unter AGPL-3.0 steht. Es sind
   fünf kurze Regeln, die sich auch an den Daten ablesen lassen. Entscheiden, ob das so bleibt oder `src/planer/` unter
   AGPL-3.0 kommt (das Repo hat noch keine Lizenz).

## Aufgaben

1. **Architektur und Datenmodell** (erledigt, PR `simonbruder-hub/study-hub#1`).
2. **Ablage für Formelsammlungen und Prüfungen** (erledigt, PR `simonbruder-hub/study-hub#3`; Doku in
   `docs/ARCHITEKTUR.md`, Abschnitt 3, und `supabase/README.md`).
3. **Formelbuch: Grundgerüst und erste Themen** (erledigt, PR `simonbruder-hub/study-hub#7`; Anleitung in
   `docs/INHALTE.md`).
4. **Lernlabor umziehen** (das Lernlabor ist vorerst stillgelegt; vor dem Start klären, ob der Umzug noch gewünscht
   ist): Simulator, Theorie und Aufgaben aus `apps/lernlabor/` übernehmen, die Theorie in
   Formel-Knoten überführen, Schaltungen an die Knoten hängen. Im Repo `apps` Startseite, Taktwerk-Links und eine
   Weiterleitung auf die neue Adresse anpassen.
5. **Simulations-Standard:** Format für Simulationen pro Modul festlegen und an zwei Beispielen umsetzen
   (Lernlabor im Browser, PLECS oder Simulink als Datei mit Bild und Ergebnis).
6. **Lernhilfen:** KI-Prompt-Knopf, Regler mit Graphen, Videos und Links pro Knoten.

7. **Datenschutz und Impressum:** Seite in der App mit Datenschutzerklärung (was die Ablage speichert: Mail-Adresse,
   Uploads, Abrufe, Einschätzungen, Meldungen; wie lange; Rechte; Kontakt) und Impressum, verlinkt im Fuss und beim
   Login. Vor der Einladung weiterer Studierender. Mitbringen: Kontaktadresse für die Website.
8. **Datenbank mit der Supabase CLI:** `supabase/schema.sql` in Migrationen überführen, TypeScript-Typen erzeugen
   (`supabase gen types`) und in `src/vault/supabaseApi.ts` nutzen, damit Tippfehler bei Tabellen und Spalten beim
   Build auffallen. Die Tests der Regeln bleiben.
9. **Code-Stil:** ESLint und Prettier, Prüfung in der CI. Das einmalige Formatieren des ganzen Codes als eigener PR,
   damit der Diff nur Formatierung zeigt.
10. **Backups der Ablage:** regelmässige Sicherung der Datenbank und der Originale im Speicher `eingang`, z. B. mit einer
    GitHub Action. Vorher klären, wo die Sicherung liegen darf (nicht im öffentlichen Repo).
11. **Barrierefreiheit:** axe in den End-to-End-Tests, gefundene Probleme beheben.
12. **Schaltbilder in Knoten:** eigene Bilder (SVG) neben dem Knoten und `{figure}` in der MyST-Teilmenge; die Prüfung
    kontrolliert Datei, Grösse und Alternativtext. Viele Knoten (Teiler, Ersatzquelle, RC) brauchen eine Schaltung.
13. **Ablage und Formelbuch verknüpfen:** beim Hochladen die nötigen Formeln wählen (`linked_formula_ids`), auf der
    Knotenseite die passenden Prüfungen zeigen (nur mit Login).
14. **Semesterplaner einbinden** (erledigt, PR `simonbruder-hub/study-hub#9`; Doku in `docs/SEMESTERPLANER.md`).
15. **Semesterplaner: MSP sichtbar, Module ohne Termine** (erledigt, PR `simonbruder-hub/study-hub#11`; Doku in
    `docs/SEMESTERPLANER.md`, Abschnitt Bedienung).

## Technische Hinweise

Die meisten stehen in `CLAUDE.md`. Hier nur, was für spätere Aufgaben zählt:

- Vorbild ist das Repo `simonbruder-hub/apps` (gleicher Stack, gleiche Arbeitsweise).
- KaTeX 0.18, weil 0.16 eine Sicherheitswarnung hat. Das Lernlabor nutzt noch 0.16, beim Umzug beachten.
- GitHub hält geplante Läufe an, wenn 60 Tage lang nichts im Repo passiert. Dann holt niemand mehr Stundenpläne, der
  Semesterplaner zeigt das mit einem gelben Punkt («Abgeholt vor 3 Tagen»). Unter Actions den Workflow wieder einschalten.
- pdf-lib ist nach ES5 übersetzt: `instanceof EncryptedPDFError` greift nicht, geschützte PDFs erkennt
  `src/vault/pdfcheck.ts` darum auch am Text der Meldung.
