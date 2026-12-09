import { api, ApiError, daten, LIVE } from "./api";
import { readCache, writeCache, writeLectureCache } from "./cache";
import type { LectureDTO, RevisionDTO, TermDTO } from "./dto";
import { buildDataset, toTerms, type RawCatalog } from "./normalize";
import type { DataSource, Dataset, Revision, Term } from "../domain/types";

/**
 * Lädt die Daten in dieser Reihenfolge:
 *   1. Quelle: im Build die stündlich geholten Dateien in daten/, beim Entwickeln die API (siehe api.ts).
 *      Semester und Versionen immer zuerst von dort, damit neue Stundenpläne sofort sichtbar sind.
 *   2. localStorage, wenn die Quelle nicht erreichbar ist (offline)
 *   3. nur beim Entwickeln: die Dateien in daten/, falls mit npm run planer:daten geholt
 */

const STATIC_TTL_MS = 12 * 3600 * 1000;

interface TermsPayload {
  terms: TermDTO[];
  revisions: Record<string, RevisionDTO[]>;
  /** Zeitpunkt, zu dem die Daten bei der API geholt wurden */
  savedAt?: number;
}

export interface TermsResult {
  terms: Term[];
  source: DataSource;
  fetchedAt: number;
}

function termsFromPayload(p: TermsPayload): Term[] {
  const map = new Map<number, RevisionDTO[]>();
  for (const [k, v] of Object.entries(p.revisions)) map.set(Number(k), v);
  return toTerms(p.terms, map);
}

/** Beim Entwickeln: Dateien aus daten/ als letzte Rückfallebene */
async function fallback<T>(file: string): Promise<T | null> {
  if (!LIVE) return null;
  try {
    return await daten<T>(file);
  } catch {
    return null;
  }
}

async function fetchTerms(): Promise<TermsPayload> {
  if (!LIVE) return daten<TermsPayload>("terms.json");
  const terms = await api.terms();
  const revs = await Promise.all(terms.map((t) => api.revisions(t.pk)));
  return { terms, revisions: Object.fromEntries(terms.map((t, i) => [String(t.pk), revs[i]])), savedAt: Date.now() };
}

export async function loadTerms(): Promise<TermsResult> {
  try {
    const payload = await fetchTerms();
    writeCache("terms", payload);
    return { terms: termsFromPayload(payload), source: "network", fetchedAt: payload.savedAt ?? 0 };
  } catch (e) {
    const cached = readCache<TermsPayload>("terms");
    if (cached) return { terms: termsFromPayload(cached.value), source: "cache", fetchedAt: cached.value.savedAt ?? cached.savedAt };
    const snap = await fallback<TermsPayload>("terms.json");
    if (snap) return { terms: termsFromPayload(snap), source: "snapshot", fetchedAt: snap.savedAt ?? 0 };
    throw e;
  }
}

async function fetchCatalog(): Promise<RawCatalog> {
  if (!LIVE) return daten<RawCatalog>("static.json");
  const [modules, lecturers, courses] = await Promise.all([api.modules(), api.lecturers(), api.courses()]);
  return { modules, lecturers, courses };
}

export async function loadCatalog(force = false): Promise<{ raw: RawCatalog; source: DataSource }> {
  const cached = readCache<RawCatalog>("static");
  if (cached && !force && Date.now() - cached.savedAt < STATIC_TTL_MS) {
    return { raw: cached.value, source: "cache" };
  }
  try {
    const raw = await fetchCatalog();
    writeCache("static", raw);
    return { raw, source: "network" };
  } catch (e) {
    if (cached) return { raw: cached.value, source: "cache" };
    const snap = await fallback<RawCatalog>("static.json");
    if (snap) return { raw: snap, source: "snapshot" };
    throw e;
  }
}

const lectureFile = (term: Term, revision: Revision) => `lectures-${term.pk}-${revision.pk}.json`;

async function loadLectures(term: Term, revision: Revision): Promise<{ lectures: LectureDTO[]; source: DataSource }> {
  // Eine Revision ändert sich nur, wenn last_update_date wechselt, darum ist das Teil des Keys.
  const key = `lectures.${term.pk}.${revision.pk}.${revision.updatedDate}`;
  const cached = readCache<LectureDTO[]>(key);
  if (cached) return { lectures: cached.value, source: "cache" };
  try {
    const lectures = LIVE ? await api.lectures(term.pk, revision.pk) : await daten<LectureDTO[]>(lectureFile(term, revision));
    writeLectureCache(key, lectures);
    return { lectures, source: "network" };
  } catch (e) {
    const snap = await fallback<LectureDTO[]>(lectureFile(term, revision));
    if (snap) return { lectures: snap, source: "snapshot" };
    throw e;
  }
}

export async function loadDataset(term: Term, revision: Revision, raw: RawCatalog): Promise<Dataset> {
  const { lectures, source } = await loadLectures(term, revision);
  return buildDataset(term, revision, lectures, raw, source);
}

export function describeError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.offline) {
      return LIVE ? "Keine Verbindung zur Modulplaner-API. Bist du online?" : "Die Stundenpläne liessen sich nicht laden. Bist du online?";
    }
    if (!LIVE && e.status === 404) {
      return "Hier liegen noch keine Stundenpläne. Sie kommen mit der nächsten stündlichen Aktualisierung.";
    }
    return e.message;
  }
  return "Unbekannter Fehler beim Laden der Stundenpläne.";
}
