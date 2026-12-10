import { describe, expect, it } from "vitest";
import { buildDataset, prettyRoom, toTerms } from "../data/normalize";
import type { LectureDTO, ModuleDTO } from "../data/dto";
import { diffPlan } from "./diff";
import { buildIcs, firstOccurrence, foldLine } from "./ics";
import { conflictingIds, conflictsFor, layoutDay, offeringEntries, overlaps, planEntries, weekStats } from "./schedule";
import { emptyFilters, isProject, searchModules, searchUnscheduled } from "./search";
import { cleanExtras, decodePlan, encodePlan, parseLegacyLink } from "./share";
import { parseTime, plural, termLabel } from "./time";
import { semesterLabel, semesterRank } from "./search";

const H = 3600;

const modules: ModuleDTO[] = [
  { pk: 1, short: "gdb", name: "Grundkompetenz Datenbanken", courses: [9], ects: 3, marks: [1], internal_module_pk: "123" },
  { pk: 2, short: "webpr", name: "Web Programming", courses: [9], ects: 3, marks: [] },
  { pk: 3, short: "mst2", name: "Mess- und Sensortechnik 2 (EN)", courses: [3], ects: null, marks: [] },
  { pk: 4, short: "ipro3", name: "Projekt 3", courses: [9], ects: 6, marks: [] },
  // Ohne Termine im Fixture: nur im Katalog
  { pk: 5, short: "pro5X", name: "Projekt 5 Beispieltechnik", courses: [3], ects: 6, marks: [] },
  { pk: 6, short: "bsx", name: "Beispielseminar (MSP)", courses: [3], ects: 3, marks: [1] },
  { pk: 7, short: "altx", name: "Altes Modul", courses: [9], ects: null, marks: [] },
];
const catalog = {
  modules,
  lecturers: [
    { pk: 10, short: "KeAnHB", first_name: "Andrea", surname: "Kennel" },
    { pk: 11, short: "KöDiCA", first_name: "Dieter", surname: "Köhler" },
  ],
  courses: [
    { pk: 9, school: "FHNW", name: "Informatik" },
    { pk: 3, school: "FHNW", name: "Elektro- und Informationstechnik" },
  ],
};
const lec = (p: Partial<LectureDTO>): LectureDTO => ({
  pk: Math.floor(Math.random() * 1e6),
  module_pk: 1,
  class: "2Da",
  weekday: 0,
  starts: 8 * H,
  ends: 10 * H,
  rooms: [],
  lecturers: [],
  lecture_series_type: 0,
  lecture_execution_method: 0,
  ...p,
});

const term = toTerms(
  [{ pk: 13, name: "27FS", start_date: 1803254400, end_date: 1820707200 }],
  new Map([
    [
      13,
      [
        { pk: 41, name: "version 04", term_pk: 13, export_date: 1, last_update_date: 1, changes: "" },
        { pk: 42, name: "version 05", term_pk: 13, export_date: 2, last_update_date: 2, changes: "" },
      ],
    ],
  ]),
)[0];

function dataset(lectures: LectureDTO[], rev = term.revisions[0]) {
  return buildDataset(term, rev, lectures, catalog, "network");
}

const base = dataset([
  lec({ module_pk: 1, class: "2Da", weekday: 3, starts: 13.25 * H, ends: 15 * H, rooms: ["5.3B51"], lecturers: [10] }),
  lec({ module_pk: 1, class: "4Ea", weekday: 1, starts: 8.25 * H, ends: 10 * H }),
  lec({ module_pk: 2, class: "0IFW-eng", weekday: 0, starts: 8.25 * H, ends: 11 * H, lecturers: [11] }),
  lec({ module_pk: 2, class: "0IFW-eng", weekday: 2, starts: 14 * H, ends: 15 * H, lecturers: [11] }),
  lec({ module_pk: 3, class: "1Ebb", weekday: 0, starts: 10 * H, ends: 12 * H }),
  lec({ module_pk: 4, class: "0IFB-a", weekday: 0, starts: 0, ends: 60, lecture_execution_method: 1 }),
]);

describe("normalize", () => {
  it("sortiert Revisionen neueste zuerst", () => {
    expect(term.revisions.map((r) => r.name)).toEqual(["version 05", "version 04"]);
  });
  it("gruppiert nach Modul und Klasse und erkennt Flags", () => {
    expect(base.offerings.map((o) => o.key)).toEqual(["gdb|2Da", "gdb|4Ea", "ipro3|0IFB-a", "mst2|1Ebb", "webpr|0IFW-eng"]);
    const web = base.byKey.get("webpr|0IFW-eng")!;
    expect(web.weekly).toHaveLength(2);
    expect(web.flags.english).toBe(true);
    expect(web.lecturers[0].name).toBe("Dieter Köhler");
    const mst = base.byKey.get("mst2|1Ebb")!;
    expect(mst.flags.partTime).toBe(true);
    expect(mst.flags.english).toBe(true); // aus Modulname "(EN)"
    expect(mst.module.ects).toBeNull();
    expect(base.byKey.get("ipro3|0IFB-a")!.isBlock).toBe(true);
    expect(base.byKey.get("gdb|2Da")!.module.msp).toBe(true);
    expect(base.courses).toEqual(["Elektro- und Informationstechnik", "Informatik"]);
  });
});

describe("schedule", () => {
  it("zählt anschliessende Termine nicht als Überschneidung", () => {
    expect(overlaps({ weekday: 0, start: 10 * H, end: 11 * H }, { weekday: 0, start: 11 * H, end: 12 * H })).toBe(false);
    expect(overlaps({ weekday: 0, start: 10 * H, end: 11 * H }, { weekday: 0, start: 10.5 * H, end: 12 * H })).toBe(true);
    expect(overlaps({ weekday: 0, start: 10 * H, end: 11 * H }, { weekday: 1, start: 10 * H, end: 11 * H })).toBe(false);
  });

  it("layoutDay bildet Cluster, damit sich nichts optisch überdeckt", () => {
    // A überlappt B und C, B und C nicht → zwei Spalten, C kann Spalte von B wiederverwenden
    const A = { id: "A", start: 8 * H, end: 12 * H };
    const B = { id: "B", start: 8 * H, end: 9 * H };
    const C = { id: "C", start: 10 * H, end: 11 * H };
    const D = { id: "D", start: 13 * H, end: 14 * H };
    const placed = layoutDay([A, B, C, D]);
    const by = Object.fromEntries(placed.map((p) => [p.item.id, p]));
    expect(by.A.cols).toBe(2);
    expect(by.B.cols).toBe(2);
    expect(by.C.col).toBe(by.B.col);
    expect(by.A.col).not.toBe(by.B.col);
    expect(by.D).toMatchObject({ col: 0, cols: 1 });
  });

  it("findet Konflikte zwischen Klassen und eigenen Terminen", () => {
    const offerings = [base.byKey.get("webpr|0IFW-eng")!, base.byKey.get("mst2|1Ebb")!];
    const entries = planEntries(offerings, [{ id: "x", name: "Arbeit", weekday: 2, start: 14.5 * H, end: 17 * H }]);
    const ids = conflictingIds(entries);
    expect(ids.has("webpr|0IFW-eng#0")).toBe(true); // Mo 08:15 bis 11 gegen mst2 Mo 10 bis 12
    expect(ids.has("mst2|1Ebb#0")).toBe(true);
    expect(ids.has("ev:x")).toBe(true); // Mi 14:30 gegen webpr Mi 14 bis 15
    const gdb = base.byKey.get("gdb|2Da")!;
    expect(conflictsFor(gdb, entries)).toHaveLength(0);
    expect(conflictsFor(base.byKey.get("gdb|4Ea")!, offeringEntries(gdb))).toHaveLength(0);
  });

  it("rechnet ECTS pro Modul nur einmal", () => {
    const s = weekStats([base.byKey.get("gdb|2Da")!, base.byKey.get("gdb|4Ea")!, base.byKey.get("mst2|1Ebb")!]);
    expect(s.ects).toBe(3);
    expect(s.ectsUnknown).toBe(1);
    expect(s.mspCount).toBe(1);
  });
});

describe("search", () => {
  const ctx = { planned: new Set<string>(), plannedModules: new Set<string>(), entries: [], completed: new Set<string>() };
  it("findet über Dozierenden-Namen ohne Akzente", () => {
    const r = searchModules(base, { ...emptyFilters(), query: "kohler" }, ctx);
    expect(r.map((x) => x.module.short)).toEqual(["webpr"]);
  });
  it("priorisiert exakte Kürzel", () => {
    const r = searchModules(base, { ...emptyFilters(), query: "gdb" }, ctx);
    expect(r[0].module.short).toBe("gdb");
    expect(r[0].offerings).toHaveLength(2);
  });
  it("filtert nach Tag, Studiengang und Konfliktfreiheit", () => {
    expect(searchModules(base, { ...emptyFilters(), days: [3] }, ctx).map((r) => r.module.short)).toEqual(["gdb"]);
    expect(searchModules(base, { ...emptyFilters("Elektro- und Informationstechnik") }, ctx).map((r) => r.module.short)).toEqual(["mst2"]);
    const entries = offeringEntries(base.byKey.get("webpr|0IFW-eng")!);
    const r = searchModules(base, { ...emptyFilters(), conflictFree: true }, { ...ctx, entries });
    expect(r.map((x) => x.module.short)).not.toContain("mst2");
  });
});

describe("Module ohne Termine", () => {
  const ctx = { planned: new Set<string>(), plannedModules: new Set<string>(), entries: [], completed: new Set<string>() };
  it("kommen aus dem Katalog, nicht aus den Terminen", () => {
    expect(base.unscheduled.map((m) => m.short)).toEqual(["altx", "bsx", "pro5X"]);
    expect(base.modules.get("gdb")).toBe(base.byKey.get("gdb|2Da")!.module);
    expect(base.modules.get("bsx")!.msp).toBe(true);
  });
  it("zeigt Projekte zuerst und filtert wie bei den Klassen", () => {
    const et = "Elektro- und Informationstechnik";
    expect(searchUnscheduled(base, emptyFilters(et), ctx).map((m) => m.short)).toEqual(["pro5X", "bsx"]);
    expect(searchUnscheduled(base, { ...emptyFilters(), query: "projekt" }, ctx).map((m) => m.short)).toEqual(["pro5X"]);
    expect(searchUnscheduled(base, { ...emptyFilters(), mspOnly: true }, ctx).map((m) => m.short)).toEqual(["bsx"]);
    const planned = { ...ctx, plannedModules: new Set(["bsx"]) };
    expect(searchUnscheduled(base, { ...emptyFilters(), hidePlanned: true }, planned).map((m) => m.short)).toEqual(["pro5X", "altx"]);
    expect(isProject(base.modules.get("pro5X")!)).toBe(true);
    expect(isProject(base.modules.get("bsx")!)).toBe(false);
  });
  it("fallen bei Filtern nach Tag, Zeit oder Konflikten weg", () => {
    expect(searchUnscheduled(base, { ...emptyFilters(), days: [0] }, ctx)).toEqual([]);
    expect(searchUnscheduled(base, { ...emptyFilters(), dayparts: ["morning"] }, ctx)).toEqual([]);
    expect(searchUnscheduled(base, { ...emptyFilters(), conflictFree: true }, ctx)).toEqual([]);
  });
  it("zählen bei ECTS und MSP mit, jedes Modul nur einmal", () => {
    const pro = base.modules.get("pro5X")!;
    const bsx = base.modules.get("bsx")!;
    const s = weekStats([base.byKey.get("gdb|2Da")!], [pro, bsx, pro]);
    expect(s.ects).toBe(12);
    expect(s.mspCount).toBe(2);
    expect(s.modules).toBe(3);
    expect(s.hours).toBeCloseTo(1.75);
  });
});

describe("diff", () => {
  it("meldet entfallene und geänderte Klassen mit Alternativen", () => {
    const next = dataset(
      [
        lec({ module_pk: 1, class: "4Ea", weekday: 1, starts: 8.25 * H, ends: 10 * H }),
        lec({ module_pk: 2, class: "0IFW-eng", weekday: 0, starts: 8.25 * H, ends: 11 * H, rooms: ["5.2B53"], lecturers: [11] }),
        lec({ module_pk: 2, class: "0IFW-eng", weekday: 2, starts: 14 * H, ends: 15 * H, lecturers: [11] }),
      ],
      term.revisions[0],
    );
    const changes = diffPlan(["gdb|2Da", "webpr|0IFW-eng", "ipro3|0IFB-a"], base, next);
    const gdb = changes.find((c) => c.key === "gdb|2Da")!;
    expect(gdb.kind).toBe("removed");
    expect(gdb.alternatives).toEqual(["gdb|4Ea"]);
    const web = changes.find((c) => c.key === "webpr|0IFW-eng")!;
    expect(web.kind).toBe("changed");
    expect(web.details[0]).toContain("Raum");
  });
});

describe("share", () => {
  const plan = {
    name: "Mein Plan ÄÖÜ",
    term: "27FS",
    revision: "version 05",
    items: ["gdb|2Da", "webpr|0IFW-eng"],
    events: [{ id: "1", name: "Prüfung ~~~ >>> ü", weekday: 2, start: 8 * H, end: 12 * H }],
  };
  it("überlebt den Round-Trip auch mit Zeichen, die im Original kaputt gingen", () => {
    const code = encodePlan(plan);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    const back = decodePlan(code)!;
    expect(back.name).toBe(plan.name);
    expect(back.items).toEqual(plan.items);
    expect(back.events[0]).toMatchObject({ name: plan.events[0].name, weekday: 2, start: 8 * H, end: 12 * H });
  });
  it("nimmt Module ohne Termine mit, alte Links bleiben gleich", () => {
    expect(decodePlan(encodePlan({ ...plan, extras: ["pro5X", "bsx"] }))!.extras).toEqual(["pro5X", "bsx"]);
    expect(encodePlan({ ...plan, extras: [] })).toBe(encodePlan(plan));
    expect(decodePlan(encodePlan(plan))!.extras).toEqual([]);
  });
  it("bereinigt die Kürzel der Module ohne Termine", () => {
    expect(cleanExtras(["pro5X", "pro5X", "", 7, "a|b", null])).toEqual(["pro5X"]);
    expect(cleanExtras(undefined)).toEqual([]);
  });
  it("lehnt Müll ab", () => {
    expect(decodePlan("%%%")).toBeNull();
    expect(decodePlan(btoa('{"v":2}'))).toBeNull();
  });
  it("importiert Links aus dem Original-Modulplaner, auch mit mehreren +", () => {
    const state = JSON.stringify({
      termRevision: "27FS|version 05",
      modules: ["2Da-gdb", "0IFW-eng-webpr"],
      personalEvents: [{ name: ">>>>>>", weekday: 1, from: 8 * H, to: 9 * H, id: "a" }],
      name: "Plan X",
    });
    const b64 = btoa(String.fromCharCode(...new TextEncoder().encode(state)));
    expect((b64.match(/\+/g) ?? []).length).toBeGreaterThanOrEqual(2);
    // So wie der Browser den Link nach URLSearchParams-Dekodierung kennt, und roh
    for (const link of [`https://x/#/?state=${b64}`, `https://x/#/?state=${b64.replace(/\+/g, " ")}`]) {
      const p = parseLegacyLink(link)!;
      expect(p.term).toBe("27FS");
      expect(p.items).toEqual(["gdb|2Da", "webpr|0IFW-eng"]);
      expect(p.events[0].name).toBe(">>>>>>");
      expect(p.extras).toEqual([]);
    }
  });
});

describe("ics", () => {
  it("startet am ersten passenden Wochentag ab Semesterbeginn", () => {
    // 1803254400 = Mo 22.02.2027
    expect(firstOccurrence(1803254400, 0).toISOString().slice(0, 10)).toBe("2027-02-22");
    expect(firstOccurrence(1803254400, 3).toISOString().slice(0, 10)).toBe("2027-02-25");
  });
  it("erzeugt gültige Serientermine", () => {
    const res = buildIcs({
      planName: "Mein Plan",
      term,
      offerings: [base.byKey.get("gdb|2Da")!, base.byKey.get("webpr|0IFW-eng")!],
      events: [{ id: "e1", name: "Sport; Gym, Halle", weekday: 4, start: 18 * H, end: 19 * H }],
      weeks: 14,
      now: new Date(Date.UTC(2026, 11, 8)),
    });
    expect(res.series).toBe(4);
    expect(res.filename).toBe("stundenplan-27FS-mein-plan.ics");
    expect(res.text).toContain("DTSTART;TZID=Europe/Zurich:20270225T131500");
    expect(res.text).toContain("RRULE:FREQ=WEEKLY;COUNT=14");
    expect(res.text).toContain("SUMMARY:Sport\\; Gym\\, Halle");
    expect(res.text.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it("schreibt MSP in den Titel, nur einmal", () => {
    const bsx = dataset([lec({ module_pk: 6, class: "5Ea", weekday: 1, starts: 8 * H, ends: 10 * H })]).byKey.get("bsx|5Ea")!;
    const res = buildIcs({
      planName: "P",
      term,
      offerings: [bsx, base.byKey.get("gdb|2Da")!, base.byKey.get("webpr|0IFW-eng")!],
      events: [],
      weeks: 14,
    });
    const flat = res.text.replace(/\r\n /g, "");
    expect(flat).toContain("SUMMARY:bsx (MSP): Beispielseminar\r\n");
    expect(flat).toContain("SUMMARY:gdb (MSP): Grundkompetenz Datenbanken");
    expect(flat).toContain("SUMMARY:webpr: Web Programming");
    expect(flat).toContain("3 ECTS · mit Modulschlussprüfung (MSP)");
  });
  it("faltet lange Zeilen", () => {
    const folded = foldLine("DESCRIPTION:" + "ä".repeat(80));
    expect(folded.split("\r\n ").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});

describe("time", () => {
  it("parst und beschriftet", () => {
    expect(parseTime("08:15")).toBe(8.25 * H);
    expect(parseTime("25:00")).toBeNull();
    expect(termLabel("27FS")).toBe("FS 2027");
  });

  it("wählt Einzahl oder Mehrzahl", () => {
    expect(plural(1, "Klasse", "Klassen")).toBe("1 Klasse");
    expect(plural(0, "Klasse", "Klassen")).toBe("0 Klassen");
    expect(plural(3, "Termin", "Termine")).toBe("3 Termine");
  });
});

describe("prettyRoom", () => {
  it("trennt Raumcode und Bezeichnung, lässt den Rest in Ruhe", () => {
    expect(prettyRoom("5.3B51Learning-Lab")).toBe("5.3B51 Learning-Lab");
    expect(prettyRoom("5.3C59LearningLab")).toBe("5.3C59 LearningLab");
    expect(prettyRoom("1.-111")).toBe("1.-111");
    expect(prettyRoom("5.2B53")).toBe("5.2B53");
    expect(prettyRoom("Online")).toBe("Online");
    expect(prettyRoom("DSMixedZone")).toBe("DSMixedZone");
  });
});

describe("Semester aus dem Klassenkürzel", () => {
  it("liest die Semesterziffer und ordnet Sonderklassen eigenen Gruppen zu", () => {
    expect(semesterRank("2Ea")).toBe(2);
    expect(semesterRank("6Eeng")).toBe(6);
    expect(semesterRank("8Sbb")).toBe(8);
    expect(semesterLabel(semesterRank("4Mbb"))).toBe("4. Semester");
    expect(semesterLabel(semesterRank("8KBa"))).toBe("Kontextmodule");
    expect(semesterLabel(semesterRank("8MSE-HSI"))).toBe("Master (MSE)");
    expect(semesterLabel(semesterRank("0IFW-a"))).toBe("Ohne festes Semester");
    expect(semesterLabel(semesterRank("alle"))).toBe("Ohne festes Semester");
    expect(semesterRank("6Mp")).toBeLessThan(semesterRank("0IFB-a"));
  });
});
