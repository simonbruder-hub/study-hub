import { DAYS_SHORT, fmtRange } from "./time";
import type { Dataset, Offering } from "./types";

export interface PlanChange {
  key: string;
  short: string;
  className: string;
  kind: "removed" | "changed";
  details: string[];
  alternatives: string[]; // Keys anderer Klassen desselben Moduls in der neuen Revision
}

function times(o: Offering): string {
  return o.weekly.map((s) => `${DAYS_SHORT[s.weekday]} ${fmtRange(s.start, s.end)}`).join(", ") || "Blockmodul";
}

function rooms(o: Offering): string {
  return [...o.rooms].sort().join(", ") || "kein Raum";
}

function lecturers(o: Offering): string {
  return o.lecturers
    .map((l) => l.name)
    .sort()
    .join(", ") || "niemand eingetragen";
}

/** Was ändert sich für die geplanten Klassen zwischen zwei Revisionen? */
export function diffPlan(items: string[], before: Dataset, after: Dataset): PlanChange[] {
  const changes: PlanChange[] = [];
  for (const key of items) {
    const [short, className] = key.split("|");
    const old = before.byKey.get(key);
    const now = after.byKey.get(key);
    if (!now) {
      if (!old) continue; // war schon vorher nicht da: nicht Teil dieses Diffs
      changes.push({
        key,
        short,
        className,
        kind: "removed",
        details: ["Klasse ist im neuen Stundenplan nicht mehr vorhanden."],
        alternatives: (after.byModule.get(short) ?? []).map((o) => o.key),
      });
      continue;
    }
    if (!old) continue;
    const details: string[] = [];
    if (times(old) !== times(now)) details.push(`Zeit: ${times(old)} → ${times(now)}`);
    if (rooms(old) !== rooms(now)) details.push(`Raum: ${rooms(old)} → ${rooms(now)}`);
    if (lecturers(old) !== lecturers(now)) details.push(`Dozierende: ${lecturers(old)} → ${lecturers(now)}`);
    if (details.length > 0) changes.push({ key, short, className, kind: "changed", details, alternatives: [] });
  }
  return changes;
}

export interface DatasetDiff {
  added: number;
  removed: number;
}

export function diffDatasets(before: Dataset, after: Dataset): DatasetDiff {
  let added = 0;
  let removed = 0;
  for (const k of after.byKey.keys()) if (!before.byKey.has(k)) added++;
  for (const k of before.byKey.keys()) if (!after.byKey.has(k)) removed++;
  return { added, removed };
}
