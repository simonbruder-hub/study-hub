import type { CourseDTO, LectureDTO, LecturerDTO, ListResponse, ModuleDTO, RevisionDTO, TermDTO } from "./dto";

/**
 * Zugriff auf die Stundenpläne, auf zwei Wegen:
 *   live    beim Entwickeln direkt an die Modulplaner-API, über den Proxy des Dev-Servers (vite.config.ts)
 *   daten   im Build die Dateien im Ordner daten/ neben der Seite. Die API erlaubt keine Abrufe von fremden
 *           Seiten (kein CORS), darum holt eine GitHub Action die Daten stündlich (scripts/planer-daten.mjs).
 */
export const LIVE = import.meta.env.DEV;
const API = "/planer-api";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly offline: boolean,
  ) {
    super(message);
  }
}

async function getJSON<T>(url: string, label: string, init: RequestInit = {}, timeoutMs = 20000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, headers: { Accept: "application/json" }, signal: ctrl.signal });
    if (!res.ok) throw new ApiError(`Antwort ${res.status} auf ${label}`, res.status, false);
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("json")) throw new ApiError(`Unerwartete Antwort auf ${label}`, res.status, false);
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError("Keine Verbindung", null, true);
  } finally {
    clearTimeout(timer);
  }
}

async function list<T>(path: string): Promise<T[]> {
  const res = await getJSON<ListResponse<T>>(`${API}${path}`, path);
  return Array.isArray(res?.data) ? res.data : [];
}

export const api = {
  terms: () => list<TermDTO>("/terms"),
  revisions: (termPk: number) => list<RevisionDTO>(`/terms/${termPk}/revisions`),
  lectures: (termPk: number, revisionPk: number) =>
    list<LectureDTO>(`/terms/${termPk}/revisions/${revisionPk}/lectures`),
  modules: () => list<ModuleDTO>("/modules"),
  lecturers: () => list<LecturerDTO>("/lecturers"),
  courses: () => list<CourseDTO>("/courses"),
};

/**
 * Datei aus daten/ neben der Seite, auch wenn die Adresse ohne Schrägstrich am Ende aufgerufen wurde.
 * no-cache: Der Browser fragt jedes Mal nach, ob die Datei neu ist (kurze Antwort, wenn nicht).
 */
export function daten<T>(file: string): Promise<T> {
  const page = new URL(`${location.pathname.replace(/\/(index\.html)?$/, "")}/`, location.origin);
  return getJSON<T>(new URL(`daten/${file}`, page).href, file, { cache: "no-cache" });
}
