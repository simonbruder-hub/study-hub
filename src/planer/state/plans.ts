import { reactive, watch } from "vue";
import { cleanExtras, MAX_EXTRAS } from "../domain/share";
import type { PersonalEvent, Plan } from "../domain/types";
import { load, save, uid } from "./storage";
import { toast } from "./toasts";

const KEY = "studyhub.planer.plans.v1";
const ACTIVE_KEY = "studyhub.planer.activePlan.v1";
export const MAX_ITEMS = 60;

interface PlansState {
  plans: Plan[];
  activeId: string;
}

function sanitize(list: unknown): Plan[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (p): p is Plan =>
        p && typeof p.id === "string" && typeof p.name === "string" && Array.isArray(p.items) && Array.isArray(p.events),
    )
    .map((p) => ({ ...p, extras: cleanExtras(p.extras) })); // Pläne vor Aufgabe 15 haben keine Extras
}

export const plansState = reactive<PlansState>({
  plans: sanitize(load(KEY, [])),
  activeId: load(ACTIVE_KEY, ""),
});

watch(
  () => plansState.plans,
  (plans) => {
    if (!save(KEY, plans)) toast("Plan konnte nicht gespeichert werden (Browser-Speicher voll oder gesperrt).", { kind: "error" });
  },
  { deep: true },
);
watch(
  () => plansState.activeId,
  (id) => save(ACTIVE_KEY, id),
);

export function newPlan(
  name: string,
  term: string,
  revision: string,
  items: string[] = [],
  events: PersonalEvent[] = [],
  extras: string[] = [],
): Plan {
  return {
    id: uid(),
    name,
    term,
    revision,
    items: [...items],
    extras: cleanExtras(extras),
    events: events.map((e) => ({ id: uid(), name: String(e.name).slice(0, 80), weekday: e.weekday, start: e.start, end: e.end })),
    updatedAt: Date.now(),
  };
}

export function ensurePlan(term: string, revision: string): Plan {
  let plan = plansState.plans.find((p) => p.id === plansState.activeId);
  if (!plan) {
    plan = plansState.plans[0];
    if (!plan) {
      plan = newPlan("Mein Plan", term, revision);
      plansState.plans.push(plan);
    }
    plansState.activeId = plan.id;
  }
  return plan;
}

export function activePlan(): Plan | undefined {
  return plansState.plans.find((p) => p.id === plansState.activeId);
}

function touch(p: Plan) {
  p.updatedAt = Date.now();
}

export function uniqueName(base: string): string {
  const names = new Set(plansState.plans.map((p) => p.name));
  if (!names.has(base)) return base;
  let i = 2;
  while (names.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}

export function addPlan(plan: Plan, activate = true) {
  plansState.plans.push(plan);
  if (activate) plansState.activeId = plan.id;
}

export function renamePlan(id: string, name: string) {
  const p = plansState.plans.find((x) => x.id === id);
  if (!p) return;
  p.name = name.trim().slice(0, 60) || p.name;
  touch(p);
}

export function duplicatePlan(id: string): Plan | undefined {
  const p = plansState.plans.find((x) => x.id === id);
  if (!p) return;
  const copy = newPlan(uniqueName(`${p.name} (Kopie)`), p.term, p.revision, p.items, p.events, p.extras);
  addPlan(copy);
  return copy;
}

/** Löschen mit Undo: gibt eine Funktion zum Wiederherstellen zurück. */
export function deletePlan(id: string): (() => void) | undefined {
  const idx = plansState.plans.findIndex((x) => x.id === id);
  if (idx < 0) return;
  const [removed] = plansState.plans.splice(idx, 1);
  const wasActive = plansState.activeId === id;
  if (wasActive) plansState.activeId = plansState.plans[0]?.id ?? "";
  return () => {
    plansState.plans.splice(Math.min(idx, plansState.plans.length), 0, removed);
    if (wasActive) plansState.activeId = removed.id;
  };
}

export function hasItem(p: Plan, key: string) {
  return p.items.includes(key);
}

export function addItem(p: Plan, key: string): boolean {
  if (p.items.includes(key)) return true;
  if (p.items.length >= MAX_ITEMS) {
    toast(`Ein Plan kann höchstens ${MAX_ITEMS} Klassen enthalten.`, { kind: "error" });
    return false;
  }
  p.items.push(key);
  touch(p);
  return true;
}

export function removeItem(p: Plan, key: string): (() => void) | undefined {
  const i = p.items.indexOf(key);
  if (i < 0) return;
  p.items.splice(i, 1);
  touch(p);
  return () => {
    if (!p.items.includes(key)) p.items.splice(Math.min(i, p.items.length), 0, key);
  };
}

export function swapItem(p: Plan, from: string, to: string) {
  const i = p.items.indexOf(from);
  if (i < 0) addItem(p, to);
  else if (p.items.includes(to)) p.items.splice(i, 1);
  else p.items.splice(i, 1, to);
  touch(p);
}

/** Modul ohne Termine (z.B. Projekt) aufnehmen, über sein Kürzel. */
export function addExtra(p: Plan, short: string): boolean {
  if (p.extras.includes(short)) return true;
  if (p.extras.length >= MAX_EXTRAS) {
    toast(`Ein Plan kann höchstens ${MAX_EXTRAS} Module ohne Termine enthalten.`, { kind: "error" });
    return false;
  }
  p.extras.push(short);
  touch(p);
  return true;
}

export function removeExtra(p: Plan, short: string): (() => void) | undefined {
  const i = p.extras.indexOf(short);
  if (i < 0) return;
  p.extras.splice(i, 1);
  touch(p);
  return () => {
    if (!p.extras.includes(short)) p.extras.splice(Math.min(i, p.extras.length), 0, short);
  };
}

export function upsertEvent(p: Plan, ev: PersonalEvent) {
  const i = p.events.findIndex((e) => e.id === ev.id);
  if (i >= 0) p.events.splice(i, 1, ev);
  else p.events.push(ev);
  touch(p);
}

export function removeEvent(p: Plan, id: string): (() => void) | undefined {
  const i = p.events.findIndex((e) => e.id === id);
  if (i < 0) return;
  const [ev] = p.events.splice(i, 1);
  touch(p);
  return () => p.events.splice(Math.min(i, p.events.length), 0, ev);
}
