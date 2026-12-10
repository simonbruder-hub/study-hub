import type { PersonalEvent, Plan } from "./types";

/**
 * Share-Links: Der Plan steckt komprimiert im Link (kein Server).
 * Base64url statt Base64, damit „+“ und „/“ im URL nichts kaputt machen (Bug im Original).
 */

export type SharedPlan = Omit<Plan, "id" | "updatedAt">;

interface PayloadV1 {
  v: 1;
  n: string;
  t: string;
  r: string;
  k: string[];
  e: Array<[string, number, number, number]>;
  /** Module ohne Termine (Kürzel); fehlt in älteren Links */
  x?: string[];
}

export const MAX_EXTRAS = 20;

/** Kürzel der Module ohne Termine bereinigen; ältere Pläne und Links haben das Feld nicht. */
export function cleanExtras(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const shorts = list.filter((s): s is string => typeof s === "string" && s.length > 0 && s.length <= 40 && !s.includes("|"));
  return [...new Set(shorts)].slice(0, MAX_EXTRAS);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64ToBytes(b64: string): Uint8Array {
  let s = b64.replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
  while (s.length % 4 !== 0) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function encodePlan(
  plan: Pick<Plan, "name" | "term" | "revision" | "items" | "events"> & { extras?: string[] },
): string {
  const payload: PayloadV1 = {
    v: 1,
    n: plan.name,
    t: plan.term,
    r: plan.revision,
    k: plan.items,
    e: plan.events.map((e) => [e.name, e.weekday, e.start, e.end]),
  };
  // Nur wenn nötig, damit Links ohne Extras gleich kurz bleiben wie bisher
  if (plan.extras?.length) payload.x = plan.extras;
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
}

function isNum(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

function toEvents(list: Array<{ name: unknown; weekday: unknown; start: unknown; end: unknown }>): PersonalEvent[] {
  return list
    .filter((e) => typeof e.name === "string" && isNum(e.weekday) && isNum(e.start) && isNum(e.end))
    .map((e, i) => ({
      id: `shared-${i}-${Math.random().toString(36).slice(2, 8)}`,
      name: (e.name as string).slice(0, 80),
      weekday: Math.min(6, Math.max(0, Math.round(e.weekday as number))),
      start: e.start as number,
      end: e.end as number,
    }))
    .filter((e) => e.end > e.start);
}

export function decodePlan(code: string): SharedPlan | null {
  try {
    const json = new TextDecoder().decode(base64ToBytes(code));
    const p = JSON.parse(json) as Partial<PayloadV1>;
    if (p?.v !== 1 || !Array.isArray(p.k) || typeof p.t !== "string") return null;
    return {
      name: typeof p.n === "string" && p.n ? p.n.slice(0, 80) : "Geteilter Plan",
      term: p.t,
      revision: typeof p.r === "string" ? p.r : "",
      items: p.k.filter((k): k is string => typeof k === "string" && k.includes("|")).slice(0, 80),
      extras: cleanExtras(p.x),
      events: toEvents((p.e ?? []).map((e) => ({ name: e[0], weekday: e[1], start: e[2], end: e[3] }))),
    };
  } catch {
    return null;
  }
}

/**
 * Import eines Share-Links aus dem offiziellen Modulplaner (…/#/?state=<base64>).
 * Klassen-IDs dort: "<klasse>-<kürzel>", z.B. "0IFW-a-wosc".
 */
export function parseLegacyLink(input: string): SharedPlan | null {
  // Leerzeichen innerhalb des Werts zulassen: so sieht ein Link aus, dessen „+“ schon dekodiert wurden
  const m = /[?&]state=([^&#\n]+)/.exec(input.trim());
  if (!m) return null;
  let state = m[1].trim();
  try {
    if (state.includes("%")) state = decodeURIComponent(state);
  } catch {
    return null;
  }
  // Leerzeichen sind ehemalige „+“ (URLSearchParams-Dekodierung)
  state = state.replace(/ /g, "+");
  try {
    const json = new TextDecoder().decode(base64ToBytes(state));
    const data = JSON.parse(json) as {
      modules?: unknown[];
      termRevision?: string;
      version?: string;
      name?: string;
      personalEvents?: Array<{ name: unknown; weekday: unknown; from: unknown; to: unknown }>;
    };
    if (!Array.isArray(data.modules)) return null;
    const tr = data.termRevision ?? data.version ?? "";
    const [term, revision] = tr.includes("|") ? tr.split("|") : ["", ""];
    const items = data.modules
      .filter((id): id is string => typeof id === "string")
      .map((id) => {
        const i = id.lastIndexOf("-");
        return i > 0 ? `${id.slice(i + 1)}|${id.slice(0, i)}` : "";
      })
      .filter(Boolean);
    return {
      name: data.name && data.name !== "default" ? String(data.name) : "Importierter Plan",
      term,
      revision,
      items,
      extras: [],
      events: toEvents((data.personalEvents ?? []).map((e) => ({ name: e.name, weekday: e.weekday, start: e.from, end: e.to }))),
    };
  } catch {
    return null;
  }
}
