#!/usr/bin/env node
/**
 * Holt die Stundenpläne für den Semesterplaner nach web/public/planer/daten/ (nicht im Repo, siehe .gitignore).
 * Die Modulplaner-API erlaubt keine Abrufe von fremden Seiten, darum liegen die Daten als Dateien neben der Seite.
 * Auf GitHub läuft das stündlich vor dem Build (.github/workflows/pages.yml).
 *
 *   npm run planer:daten
 *   npm run planer:daten -- --seite https://simonbruder-hub.github.io/study-hub/planer/daten/
 *
 * Mit --seite kommen unveränderte Stundenplan-Versionen von der laufenden Seite statt von der API. Antwortet die API
 * nicht, übernimmt das Skript alle Daten der laufenden Seite. So bleibt die Last für die API klein, und ein Ausfall
 * der API löscht keine Daten. Andere Adresse der API: MODULPLANER_UPSTREAM=https://... npm run planer:daten
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const UPSTREAM = (process.env.MODULPLANER_UPSTREAM || 'https://modulplaner.technik.fhnw.ch').replace(/\/+$/, '');
const API = `${UPSTREAM}/api`;
const OUT = fileURLToPath(new URL('../web/public/planer/daten/', import.meta.url));
/** Die neusten Semester, die schon einen Stundenplan haben */
const MAX_SEMESTER = 4;
const GITHUB = Boolean(process.env.GITHUB_ACTIONS);

const i = process.argv.indexOf('--seite');
const SEITE = i > 0 && process.argv[i + 1] ? process.argv[i + 1].replace(/\/*$/, '/') : null;

async function getJson(url, label) {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'study-hub-semesterplaner' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Antwort ${res.status} auf ${label}`);
  return res.json();
}

async function list(path) {
  const body = await getJson(API + path, path);
  if (!Array.isArray(body?.data)) throw new Error(`Unerwartetes Format auf ${path}`);
  return body.data;
}

/** Datei der laufenden Seite oder null */
async function vonSeite(file) {
  if (!SEITE) return null;
  try {
    return await getJson(new URL(file, SEITE).href, file);
  } catch {
    return null;
  }
}

const stand = (r) => r.last_update_date ?? r.export_date;
const lectureFile = (termPk, revisionPk) => `lectures-${termPk}-${revisionPk}.json`;

async function vonApi() {
  const alle = await list('/terms');
  const revisions = {};
  for (const t of alle) revisions[t.pk] = await list(`/terms/${t.pk}/revisions`);
  const terms = alle
    .filter((t) => revisions[t.pk].length > 0)
    .sort((a, b) => b.start_date - a.start_date)
    .slice(0, MAX_SEMESTER);
  const [modules, lecturers, courses] = await Promise.all([list('/modules'), list('/lecturers'), list('/courses')]);

  // Eine Version ist unverändert, wenn die laufende Seite sie mit demselben Stand führt
  const alt = await vonSeite('terms.json');
  const altStand = new Map(Object.values(alt?.revisions ?? {}).flat().map((r) => [r.pk, stand(r)]));

  const files = [];
  let api = 0;
  for (const t of terms) {
    for (const r of revisions[t.pk]) {
      const file = lectureFile(t.pk, r.pk);
      let data = altStand.get(r.pk) === stand(r) ? await vonSeite(file) : null;
      if (!Array.isArray(data)) {
        data = await list(`/terms/${t.pk}/revisions/${r.pk}/lectures`);
        api++;
      }
      files.push({ file, data });
    }
  }
  return {
    terms: { terms, revisions: Object.fromEntries(terms.map((t) => [t.pk, revisions[t.pk]])), savedAt: Date.now() },
    statics: { modules, lecturers, courses },
    files,
    note: `${terms.map((t) => t.name).join(', ')}: ${api} Versionen von der API, ${files.length - api} unverändert von der Seite`,
  };
}

/** Rückfall: alles von der laufenden Seite, mit deren Zeitpunkt (die App zeigt dann, wie alt die Daten sind) */
async function vonDerSeite() {
  const terms = await vonSeite('terms.json');
  const statics = await vonSeite('static.json');
  if (!terms?.revisions || !statics) return null;
  const files = [];
  for (const [termPk, revs] of Object.entries(terms.revisions)) {
    for (const r of revs) {
      const file = lectureFile(termPk, r.pk);
      const data = await vonSeite(file);
      if (!Array.isArray(data)) return null;
      files.push({ file, data });
    }
  }
  return { terms, statics, files, note: 'Daten der laufenden Seite übernommen' };
}

async function save(name, data) {
  const text = JSON.stringify(data);
  await writeFile(join(OUT, name), text);
  return Buffer.byteLength(text);
}

async function main() {
  let result;
  try {
    result = await vonApi();
  } catch (e) {
    const grund = e instanceof Error ? e.message : String(e);
    result = await vonDerSeite();
    if (!result) throw new Error(`Modulplaner-API: ${grund}. ${SEITE ? 'Auch die laufende Seite lieferte keine Daten.' : 'Bist du online?'}`);
    console.log(`${GITHUB ? '::warning::' : ''}Modulplaner-API nicht erreichbar (${grund}), die Daten der laufenden Seite bleiben.`);
  }
  // Erst schreiben, wenn alles da ist: ein halber Stand wäre schlimmer als ein alter
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  let bytes = (await save('terms.json', result.terms)) + (await save('static.json', result.statics));
  for (const f of result.files) bytes += await save(f.file, f.data);
  console.log(`Stundenpläne in web/public/planer/daten/: ${result.files.length + 2} Dateien, ${(bytes / 1e6).toFixed(1)} MB. ${result.note}`);
}

main().catch((e) => {
  console.error(`${GITHUB ? '::error::' : ''}Stundenpläne nicht geholt: ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
