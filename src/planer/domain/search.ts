import { conflictsFor, type Entry } from "./schedule";
import type { Dataset, Module, Offering } from "./types";

export type Daypart = "morning" | "afternoon" | "evening";
export type StudyMode = "any" | "fulltime" | "parttime";
export type SortMode = "az" | "semester";

export interface Filters {
  sort: SortMode;
  query: string;
  course: string; // "" = alle
  days: number[];
  dayparts: Daypart[];
  ects: number[];
  mspOnly: boolean;
  englishOnly: boolean;
  blockOnly: boolean;
  studyMode: StudyMode;
  conflictFree: boolean;
  hidePlanned: boolean;
  hideCompleted: boolean;
}

export function emptyFilters(course = ""): Filters {
  return {
    sort: "az",
    query: "",
    course,
    days: [],
    dayparts: [],
    ects: [],
    mspOnly: false,
    englishOnly: false,
    blockOnly: false,
    studyMode: "any",
    conflictFree: false,
    hidePlanned: false,
    hideCompleted: true,
  };
}

/** Anzahl aktiver Filter im aufklappbaren Bereich (ohne Suche und Studiengang). */
export function activeFilterCount(f: Filters): number {
  return (
    (f.days.length > 0 ? 1 : 0) +
    (f.dayparts.length > 0 ? 1 : 0) +
    (f.ects.length > 0 ? 1 : 0) +
    Number(f.mspOnly) +
    Number(f.englishOnly) +
    Number(f.blockOnly) +
    (f.studyMode !== "any" ? 1 : 0) +
    Number(f.hidePlanned)
  );
}

export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

const haystacks = new WeakMap<Offering, string>();
function haystack(o: Offering): string {
  let h = haystacks.get(o);
  if (h == null) {
    h = normalizeText(
      [
        o.module.short,
        o.module.name,
        o.className,
        ...o.rooms,
        ...o.lecturers.flatMap((l) => [l.short, l.name]),
      ].join(" "),
    );
    haystacks.set(o, h);
  }
  return h;
}

function daypartOf(start: number): Daypart {
  if (start < 12 * 3600) return "morning";
  if (start < 17 * 3600) return "afternoon";
  return "evening";
}

function relevance(m: Module, q: string): number {
  if (!q) return 0;
  const short = normalizeText(m.short);
  const name = normalizeText(m.name);
  if (short === q) return 100;
  if (short.startsWith(q)) return 60;
  if (name.startsWith(q)) return 40;
  if (new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(name)) return 25;
  if (name.includes(q) || short.includes(q)) return 10;
  return 1;
}

export interface SearchContext {
  planned: Set<string>; // Offering-Keys
  plannedModules: Set<string>; // Modul-Kürzel
  entries: Entry[]; // geplante Einträge (für Konfliktfilter)
  completed: Set<string>; // Modul-Kürzel
}

export interface ModuleResult {
  module: Module;
  offerings: Offering[]; // passende Klassen
  totalOfferings: number;
  score: number;
  semester: number; // kleinster Semesterrang der passenden Klassen (semesterRank)
}

/* Studiensemester aus dem Klassenkürzel: «2Ea» → 2, «6Eeng» → 6.
 * Kontextmodule («8KBa»), Master («8MSE-HSI») und Klassen ohne festes Semester
 * («0IFW-a», «alle») bekommen eigene Ränge hinter den Semestern. */
export const SEMESTER_OPEN = 60;
export const SEMESTER_CONTEXT = 70;
export const SEMESTER_MASTER = 80;

export function semesterRank(className: string): number {
  if (/^\dK/.test(className)) return SEMESTER_CONTEXT;
  if (/^\dMSE/.test(className)) return SEMESTER_MASTER;
  const m = /^([1-9])[A-Za-z]/.exec(className);
  return m ? Number(m[1]) : SEMESTER_OPEN;
}

export function semesterLabel(rank: number): string {
  if (rank === SEMESTER_CONTEXT) return "Kontextmodule";
  if (rank === SEMESTER_MASTER) return "Master (MSE)";
  if (rank === SEMESTER_OPEN) return "Ohne festes Semester";
  return `${rank}. Semester`;
}

export function matchesOffering(o: Offering, f: Filters, ctx: SearchContext, tokens: string[]): boolean {
  if (f.course && !o.module.courses.includes(f.course)) return false;
  if (f.hideCompleted && ctx.completed.has(o.module.short)) return false;
  if (f.hidePlanned && ctx.plannedModules.has(o.module.short)) return false;
  if (f.mspOnly && !o.module.msp) return false;
  if (f.englishOnly && !o.flags.english) return false;
  if (f.blockOnly && !o.isBlock && !o.hasBlockPart) return false;
  if (f.studyMode === "fulltime" && o.flags.partTime) return false;
  if (f.studyMode === "parttime" && !o.flags.partTime) return false;
  if (f.ects.length > 0 && (o.module.ects == null || !f.ects.includes(o.module.ects))) return false;
  if (f.days.length > 0 && !o.weekly.some((s) => f.days.includes(s.weekday))) return false;
  if (f.dayparts.length > 0 && !o.weekly.some((s) => f.dayparts.includes(daypartOf(s.start)))) return false;
  if (f.conflictFree && !ctx.planned.has(o.key) && conflictsFor(o, ctx.entries).length > 0) return false;
  if (tokens.length > 0) {
    const h = haystack(o);
    if (!tokens.every((t) => h.includes(t))) return false;
  }
  return true;
}

/** Projekte und Bachelor Thesis heissen im Katalog «pro» mit Ziffer, z.B. pro5E, pro6Ea. */
export function isProject(m: Module): boolean {
  return /^pro\d/i.test(m.short);
}

/**
 * Module ohne Termine (Projekte, Thesis) für die eigene Liste in der Modulsuche, Projekte zuerst.
 * Filter nach Tag, Tageszeit, Block, Sprache und Konflikten betreffen Termine und Klassen:
 * Ist einer aktiv, passt kein Modul ohne Termine.
 */
export function searchUnscheduled(ds: Dataset, f: Filters, ctx: SearchContext): Module[] {
  if (f.days.length > 0 || f.dayparts.length > 0 || f.blockOnly || f.englishOnly || f.conflictFree) return [];
  const q = normalizeText(f.query.trim());
  const tokens = q.split(/\s+/).filter(Boolean);
  return ds.unscheduled
    .filter((m) => {
      if (f.course && !m.courses.includes(f.course)) return false;
      if (f.hideCompleted && ctx.completed.has(m.short)) return false;
      if (f.hidePlanned && ctx.plannedModules.has(m.short)) return false;
      if (f.mspOnly && !m.msp) return false;
      if (f.ects.length > 0 && (m.ects == null || !f.ects.includes(m.ects))) return false;
      if (tokens.length > 0) {
        const h = normalizeText(`${m.short} ${m.name}`);
        if (!tokens.every((t) => h.includes(t))) return false;
      }
      return true;
    })
    .map((m) => ({ m, score: relevance(m, q) }))
    .sort(
      (a, b) =>
        b.score - a.score || Number(isProject(b.m)) - Number(isProject(a.m)) || a.m.short.localeCompare(b.m.short, "de"),
    )
    .map((x) => x.m);
}

export function searchModules(ds: Dataset, f: Filters, ctx: SearchContext): ModuleResult[] {
  const q = normalizeText(f.query.trim());
  const tokens = q.split(/\s+/).filter(Boolean);
  const results: ModuleResult[] = [];
  for (const [, offerings] of ds.byModule) {
    const matching = offerings.filter((o) => matchesOffering(o, f, ctx, tokens));
    if (matching.length === 0) continue;
    const module = offerings[0].module;
    results.push({
      module,
      offerings: matching,
      totalOfferings: offerings.length,
      score: relevance(module, q),
      semester: Math.min(...matching.map((o) => semesterRank(o.className))),
    });
  }
  const byRelevance = (a: ModuleResult, b: ModuleResult) =>
    b.score - a.score || a.module.short.localeCompare(b.module.short, "de");
  results.sort(f.sort === "semester" ? (a, b) => a.semester - b.semester || byRelevance(a, b) : byRelevance);
  return results;
}
