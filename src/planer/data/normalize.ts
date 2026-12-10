import type { CourseDTO, LectureDTO, LecturerDTO, ModuleDTO, RevisionDTO, TermDTO } from "./dto";
import type {
  DataSource,
  Dataset,
  DeliveryType,
  Lecturer,
  Module,
  Offering,
  Revision,
  Session,
  Term,
} from "../domain/types";

const MSP_MARK = 1;

// Muster der Klassenkürzel, wie sie in den Daten der API vorkommen (der offizielle Modulplaner prüft dieselben):
// «bb» am Ende steht für berufsbegleitend, Ziffer mit «K» am Anfang für Kontext, «eng» oder «KE» mit Buchstabe am Ende
// für englisch, ebenso «(EN)» oder «(E)» am Ende des Modulnamens.
const partTimeRe = /bb\d?$/;
const firstPhaseRe = /(?:bb\d?$|^\dK)/;
const englishClassRe = /(?:eng|KE[a-z])$/;
const contextRe = /^\dK/;
const englishNameRe = /\((?:EN|E)\)\s*$/;

const deliveryTypes: DeliveryType[] = ["onsite", "online", "hybrid", "external", "flipped"];

export function offeringKey(short: string, className: string): string {
  return `${short}|${className}`;
}

/** Die API liefert z.B. "5.3B51Learning-Lab": Raumcode und Bezeichnung trennen. */
export function prettyRoom(room: string): string {
  // Nur abtrennen, wenn ein Wort folgt (Gross- + Kleinbuchstabe), nicht bei "5.2B53"
  return room.trim().replace(/^(\d+\.[\d-]*[A-Z]?\d+)(?=[A-ZÄÖÜ][a-zäöü])/, "$1 ");
}

export function toRevision(dto: RevisionDTO): Revision {
  return {
    pk: dto.pk,
    name: dto.name,
    exportDate: dto.export_date,
    updatedDate: dto.last_update_date ?? dto.export_date,
    changes: dto.changes ?? "",
  };
}

/** Semester neueste zuerst, Revisionen neueste (höchster pk) zuerst. */
export function toTerms(terms: TermDTO[], revisions: Map<number, RevisionDTO[]>): Term[] {
  return terms
    .map((t) => ({
      pk: t.pk,
      name: t.name,
      start: t.start_date,
      end: t.end_date,
      revisions: (revisions.get(t.pk) ?? []).map(toRevision).sort((a, b) => b.pk - a.pk),
    }))
    .filter((t) => t.revisions.length > 0)
    .sort((a, b) => b.start - a.start || b.pk - a.pk);
}

export function toModule(dto: ModuleDTO, courseNames: Map<number, string>): Module {
  return {
    pk: dto.pk,
    short: dto.short?.trim() || `#${dto.pk}`,
    name: dto.name?.trim() || dto.short || `Modul ${dto.pk}`,
    ects: typeof dto.ects === "number" && dto.ects > 0 ? dto.ects : null,
    msp: dto.marks?.includes(MSP_MARK) ?? false,
    courses: (dto.courses ?? [])
      .map((c) => courseNames.get(c))
      .filter((c): c is string => !!c),
    internalId: dto.internal_module_pk ?? null,
  };
}

function toLecturer(dto: LecturerDTO | undefined, pk: number): Lecturer {
  if (!dto) return { short: `#${pk}`, name: `#${pk}` };
  const name = [dto.first_name, dto.surname].filter(Boolean).join(" ").trim();
  return { short: dto.short, name: name || dto.short };
}

function sessionSort(a: Session, b: Session): number {
  return Number(a.block) - Number(b.block) || a.weekday - b.weekday || a.start - b.start;
}

function unique<T>(items: T[], key: (t: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = key(i);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export interface RawCatalog {
  modules: ModuleDTO[];
  lecturers: LecturerDTO[];
  courses: CourseDTO[];
}

export function buildDataset(
  term: Term,
  revision: Revision,
  lectures: LectureDTO[],
  catalog: RawCatalog,
  source: DataSource,
): Dataset {
  const courseNames = new Map(catalog.courses.map((c) => [c.pk, c.name.trim()]));
  const modules = new Map(catalog.modules.map((m) => [m.pk, toModule(m, courseNames)]));
  const lecturers = new Map(catalog.lecturers.map((l) => [l.pk, l]));

  // Gruppieren nach Modul + Klasse
  const groups = new Map<string, LectureDTO[]>();
  for (const l of lectures) {
    const k = `${l.module_pk}::${l.class}`;
    const g = groups.get(k);
    if (g) g.push(l);
    else groups.set(k, [l]);
  }

  const offerings: Offering[] = [];
  for (const group of groups.values()) {
    const first = group[0];
    const module =
      modules.get(first.module_pk) ??
      ({ pk: first.module_pk, short: `#${first.module_pk}`, name: `Modul ${first.module_pk}`, ects: null, msp: false, courses: [], internalId: null } satisfies Module);

    const sessions: Session[] = group
      .map((l) => ({
        weekday: l.weekday,
        start: l.starts,
        end: l.ends,
        rooms: (l.rooms ?? []).filter(Boolean).map(prettyRoom),
        lecturers: (l.lecturers ?? []).map((pk) => toLecturer(lecturers.get(pk), pk)),
        block: l.lecture_execution_method === 1,
        type: deliveryTypes[l.lecture_series_type] ?? "onsite",
      }))
      .sort(sessionSort);

    const weekly = sessions.filter((s) => !s.block);
    const className = first.class;
    offerings.push({
      key: offeringKey(module.short, className),
      module,
      className,
      sessions,
      weekly,
      isBlock: weekly.length === 0,
      hasBlockPart: sessions.some((s) => s.block),
      rooms: unique(sessions.flatMap((s) => s.rooms), (r) => r),
      lecturers: unique(sessions.flatMap((s) => s.lecturers), (l) => l.short),
      type: (weekly[0] ?? sessions[0]).type,
      flags: {
        partTime: partTimeRe.test(className),
        firstPhase: firstPhaseRe.test(className),
        english: englishClassRe.test(className) || englishNameRe.test(module.name),
        context: contextRe.test(className),
      },
    });
  }

  offerings.sort(
    (a, b) => a.module.short.localeCompare(b.module.short, "de") || a.className.localeCompare(b.className, "de"),
  );

  const byKey = new Map(offerings.map((o) => [o.key, o]));
  const byModule = new Map<string, Offering[]>();
  for (const o of offerings) {
    const list = byModule.get(o.module.short);
    if (list) list.push(o);
    else byModule.set(o.module.short, [o]);
  }

  const courses = [...new Set(offerings.flatMap((o) => o.module.courses))]
    .filter((c) => c && c !== "Unknown Course")
    .sort((a, b) => a.localeCompare(b, "de"));

  // Module ohne Termine (Projekte, Thesis) gibt es nur im Katalog, nicht in den Terminen
  const allModules = new Map<string, Module>();
  for (const m of modules.values()) if (!allModules.has(m.short)) allModules.set(m.short, m);
  for (const o of offerings) allModules.set(o.module.short, o.module);
  const unscheduled = [...allModules.values()]
    .filter((m) => !byModule.has(m.short))
    .sort((a, b) => a.short.localeCompare(b.short, "de"));

  return { term, revision, offerings, byKey, byModule, modules: allModules, unscheduled, courses, source };
}
