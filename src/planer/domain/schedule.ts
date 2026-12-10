import type { Module, Offering, PersonalEvent, Session } from "./types";

export interface Entry {
  id: string;
  owner: string; // Offering-Key oder "ev:<id>"
  weekday: number;
  start: number;
  end: number;
  offering?: Offering;
  session?: Session;
  event?: PersonalEvent;
}

export function offeringEntries(o: Offering): Entry[] {
  return o.weekly.map((s, i) => ({
    id: `${o.key}#${i}`,
    owner: o.key,
    weekday: s.weekday,
    start: s.start,
    end: s.end,
    offering: o,
    session: s,
  }));
}

export function eventEntry(e: PersonalEvent): Entry {
  return { id: `ev:${e.id}`, owner: `ev:${e.id}`, weekday: e.weekday, start: e.start, end: e.end, event: e };
}

export function planEntries(offerings: Offering[], events: PersonalEvent[]): Entry[] {
  return [...offerings.flatMap(offeringEntries), ...events.map(eventEntry)];
}

/** Echte Überschneidung: direkt anschliessende Termine (10 bis 11, 11 bis 12) zählen nicht. */
export function overlaps(a: Pick<Entry, "weekday" | "start" | "end">, b: Pick<Entry, "weekday" | "start" | "end">): boolean {
  return a.weekday === b.weekday && a.start < b.end && b.start < a.end;
}

/** Alle Einträge, die sich mit einem Eintrag eines anderen Besitzers überschneiden. */
export function conflictingIds(entries: Entry[]): Set<string> {
  const ids = new Set<string>();
  const byDay = new Map<number, Entry[]>();
  for (const e of entries) {
    const list = byDay.get(e.weekday);
    if (list) list.push(e);
    else byDay.set(e.weekday, [e]);
  }
  for (const list of byDay.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.owner !== b.owner && overlaps(a, b)) {
          ids.add(a.id);
          ids.add(b.id);
        }
      }
    }
  }
  return ids;
}

/** Anzahl unterschiedlicher Konflikt-Paare (zwischen Besitzern). */
export function conflictPairs(entries: Entry[]): Array<[Entry, Entry]> {
  const pairs: Array<[Entry, Entry]> = [];
  const seen = new Set<string>();
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i];
      const b = entries[j];
      if (a.owner === b.owner || !overlaps(a, b)) continue;
      const k = [a.owner, b.owner].sort().join("↔");
      if (seen.has(k)) continue;
      seen.add(k);
      pairs.push([a, b]);
    }
  }
  return pairs;
}

/**
 * Mit welchen geplanten Einträgen würde diese Klasse kollidieren?
 * Einträge derselben Klasse werden ignoriert; `ignoreOwners` erlaubt z.B. einen Klassenwechsel.
 */
export function conflictsFor(o: Offering, planned: Entry[], ignoreOwners: Set<string> = new Set()): Entry[] {
  const result: Entry[] = [];
  for (const s of o.weekly) {
    for (const p of planned) {
      if (p.owner === o.key || ignoreOwners.has(p.owner)) continue;
      if (overlaps(s, p) && !result.includes(p)) result.push(p);
    }
  }
  return result;
}

export interface Placed<T> {
  item: T;
  col: number;
  cols: number;
}

/**
 * Spalten-Layout für einen Tag: Überlappende Termine werden zu Clustern zusammengefasst,
 * jeder Termin bekommt die erste freie Spalte. Alle Termine eines Clusters teilen die Breite.
 */
export function layoutDay<T extends { start: number; end: number }>(items: T[]): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const placed: Placed<T>[] = [];
  let cluster: Placed<T>[] = [];
  let colEnds: number[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    const cols = colEnds.length;
    for (const p of cluster) p.cols = cols;
    placed.push(...cluster);
    cluster = [];
    colEnds = [];
  };

  for (const item of sorted) {
    if (item.start >= clusterEnd && cluster.length > 0) flush();
    let col = colEnds.findIndex((end) => end <= item.start);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(item.end);
    } else {
      colEnds[col] = item.end;
    }
    cluster.push({ item, col, cols: 1 });
    clusterEnd = cluster.length === 1 ? item.end : Math.max(clusterEnd, item.end);
  }
  if (cluster.length > 0) flush();
  return placed;
}

export interface WeekStats {
  ects: number;
  ectsUnknown: number;
  mspCount: number;
  hours: number;
  campusDays: number;
  modules: number;
}

/** Kennzahlen des Plans; Module ohne Termine (extras) zählen bei ECTS, Modulen und MSP mit. */
export function weekStats(offerings: Offering[], extras: Module[] = []): WeekStats {
  const seenModules = new Set<string>();
  let ects = 0;
  let ectsUnknown = 0;
  let mspCount = 0;
  for (const m of [...offerings.map((o) => o.module), ...extras]) {
    if (seenModules.has(m.short)) continue;
    seenModules.add(m.short);
    if (m.ects == null) ectsUnknown++;
    else ects += m.ects;
    if (m.msp) mspCount++;
  }
  const sessions = offerings.flatMap((o) => o.weekly);
  const hours = sessions.reduce((sum, s) => sum + (s.end - s.start) / 3600, 0);
  const days = new Set(sessions.filter((s) => s.type !== "online").map((s) => s.weekday));
  return { ects, ectsUnknown, mspCount, hours, campusDays: days.size, modules: seenModules.size };
}
