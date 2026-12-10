import { computed, markRaw, reactive, shallowRef } from "vue";
import { describeError, loadCatalog, loadDataset, loadTerms, type TermsResult } from "../data/repository";
import type { RawCatalog } from "../data/normalize";
import { diffPlan, type PlanChange } from "../domain/diff";
import { conflictingIds, conflictPairs, conflictsFor, planEntries, weekStats } from "../domain/schedule";
import { decodePlan, parseLegacyLink, type SharedPlan } from "../domain/share";
import { plural, termLabel } from "../domain/time";
import type { DataSource, Dataset, Module, Offering, PersonalEvent, Plan, Revision, Term } from "../domain/types";
import {
  activePlan,
  addExtra,
  addItem,
  addPlan,
  ensurePlan,
  newPlan,
  plansState,
  removeExtra,
  removeItem,
  swapItem,
  uniqueName,
} from "./plans";
import { toast } from "./toasts";

export type DialogName = "" | "export" | "share" | "revisions" | "plans" | "changes";

export const app = reactive({
  phase: "loading" as "loading" | "ready" | "error",
  error: "",
  terms: [] as Term[],
  termsSource: "network" as DataSource,
  termsFetchedAt: 0,
  loadingDataset: false,
  refreshing: false,
  /** Änderungen einer neuen Revision, die deinen Plan betreffen */
  pendingChanges: null as null | { term: string; from: string; to: string; changes: PlanChange[] },
  /** Im Hintergrund entdeckte neue Revision */
  newRevision: null as null | { term: string; revision: string },
  /** Schreibgeschützt angezeigter, geteilter Plan */
  shared: null as null | Plan,
  ui: {
    selectedKey: null as string | null,
    previewKey: null as string | null,
    eventDraft: null as null | { event: PersonalEvent; isNew: boolean },
    dialog: "" as DialogName,
    mobileTab: "plan" as "plan" | "modules",
  },
});

/** Grosse, unveränderliche Daten nicht tief reaktiv machen. */
export const dataset = shallowRef<Dataset | null>(null);
let catalog: RawCatalog | null = null;

// ---------- abgeleiteter Zustand ----------

export const currentPlan = computed<Plan | undefined>(() => app.shared ?? activePlan());
export const readOnly = computed(() => app.shared != null);

export const currentTerm = computed(() => dataset.value?.term ?? null);
export const isLatestRevision = computed(() => {
  const ds = dataset.value;
  return !ds || ds.term.revisions[0]?.pk === ds.revision.pk;
});

export const plannedOfferings = computed<Offering[]>(() => {
  const ds = dataset.value;
  const plan = currentPlan.value;
  if (!ds || !plan) return [];
  return plan.items.map((k) => ds.byKey.get(k)).filter((o): o is Offering => !!o);
});

export const missingItems = computed<string[]>(() => {
  const ds = dataset.value;
  const plan = currentPlan.value;
  if (!ds || !plan || plan.term !== ds.term.name) return [];
  return plan.items.filter((k) => !ds.byKey.has(k));
});

/** Module ohne Termine im Plan (Projekte usw.); ein Kürzel, das der Katalog nicht mehr kennt, bleibt sichtbar. */
export const plannedExtras = computed<Module[]>(() => {
  const ds = dataset.value;
  const plan = currentPlan.value;
  if (!ds || !plan) return [];
  return plan.extras.map(
    (short) =>
      ds.modules.get(short) ?? { pk: -1, short, name: "Nicht mehr im Modulkatalog", ects: null, msp: false, courses: [], internalId: null },
  );
});

export const plannedKeys = computed(() => new Set(plannedOfferings.value.map((o) => o.key)));
export const plannedModules = computed(
  () => new Set([...plannedOfferings.value.map((o) => o.module.short), ...plannedExtras.value.map((m) => m.short)]),
);
export const entries = computed(() => planEntries(plannedOfferings.value, currentPlan.value?.events ?? []));
export const conflictIds = computed(() => conflictingIds(entries.value));
export const conflicts = computed(() => conflictPairs(entries.value));
export const stats = computed(() => weekStats(plannedOfferings.value, plannedExtras.value));

// ---------- Laden ----------

function setTerms(r: TermsResult) {
  app.terms = r.terms;
  app.termsSource = r.source;
  app.termsFetchedAt = r.fetchedAt;
}

async function openRevision(term: Term, revision: Revision) {
  if (!catalog) return;
  app.loadingDataset = true;
  try {
    dataset.value = markRaw(await loadDataset(term, revision, catalog));
  } finally {
    app.loadingDataset = false;
  }
}

function readShareFromUrl() {
  const hash = location.hash;
  let shared: SharedPlan | null = null;
  const m = /[#&]s=([A-Za-z0-9_-]+)/.exec(hash);
  if (m) shared = decodePlan(m[1]);
  else if (location.href.includes("state=")) shared = parseLegacyLink(location.href);
  if (shared) {
    app.shared = { ...shared, id: "shared", updatedAt: Date.now() };
  } else if (m) {
    toast("Der geteilte Link ist ungültig oder unvollständig.", { kind: "error" });
  }
}

export async function boot() {
  readShareFromUrl();
  try {
    const [t, c] = await Promise.all([loadTerms(), loadCatalog()]);
    setTerms(t);
    catalog = markRaw(c.raw);
  } catch (e) {
    app.phase = "error";
    app.error = describeError(e);
    return;
  }
  if (app.terms.length === 0) {
    app.phase = "error";
    app.error = "Zurzeit sind keine Stundenpläne verfügbar.";
    return;
  }
  const latestTerm = app.terms[0];
  const plan = app.shared ?? ensurePlan(latestTerm.name, latestTerm.revisions[0].name);
  const term = app.terms.find((t) => t.name === plan.term) ?? latestTerm;
  if (!app.shared && !app.terms.some((t) => t.name === plan.term) && plan.items.length === 0 && plan.extras.length === 0) {
    plan.term = term.name;
  }

  try {
    await openRevision(term, term.revisions[0]);
  } catch (e) {
    app.phase = "error";
    app.error = describeError(e);
    return;
  }
  app.phase = "ready";
  if (!app.shared) await reconcilePlan(plan);
  startRevalidation();
  // Geteilter Link in einen bereits offenen Tab eingefügt
  window.addEventListener("hashchange", () => void openSharedFromUrl());
}

async function openSharedFromUrl() {
  if (!/[#&]s=/.test(location.hash)) return;
  readShareFromUrl();
  const s = app.shared;
  if (!s) return;
  app.ui.selectedKey = null;
  app.ui.dialog = "";
  const term = app.terms.find((t) => t.name === s.term) ?? app.terms[0];
  const ds = dataset.value;
  if (!term || (ds && ds.term.name === term.name && ds.revision.pk === term.revisions[0].pk)) return;
  try {
    await openRevision(term, term.revisions[0]);
  } catch (e) {
    toast(describeError(e), { kind: "error" });
  }
}

/**
 * Prüft, ob der Plan gegen eine ältere Revision erstellt wurde. Falls ja: Diff berechnen.
 * Ohne betroffene Klassen wird still übernommen, sonst erscheint ein Hinweis mit den Änderungen.
 */
async function reconcilePlan(plan: Plan | undefined) {
  const ds = dataset.value;
  if (!ds || !plan || !catalog || app.shared) return;
  const latest = ds.term.revisions[0];
  if (ds.revision.pk !== latest.pk || plan.term !== ds.term.name) return;
  if (!plan.revision || (plan.items.length === 0 && plan.events.length === 0)) {
    plan.revision = latest.name;
    return;
  }
  if (plan.revision === latest.name) return;

  const old = ds.term.revisions.find((r) => r.name === plan.revision);
  let changes: PlanChange[] = [];
  try {
    if (!old) throw new Error("alte Revision unbekannt");
    const before = await loadDataset(ds.term, old, catalog);
    changes = diffPlan(plan.items, before, ds);
  } catch {
    changes = plan.items
      .filter((k) => !ds.byKey.has(k))
      .map((key) => {
        const [short, className] = key.split("|");
        return {
          key,
          short,
          className,
          kind: "removed" as const,
          details: ["Klasse ist im neuen Stundenplan nicht mehr vorhanden."],
          alternatives: (ds.byModule.get(short) ?? []).map((o) => o.key),
        };
      });
  }
  if (changes.length === 0) {
    plan.revision = latest.name;
    toast(`Stundenplan-Version «${latest.name}» geladen. Dein Plan ist nicht betroffen.`, { kind: "success" });
  } else {
    app.pendingChanges = { term: ds.term.name, from: plan.revision, to: latest.name, changes };
  }
}

export function acknowledgeChanges() {
  const plan = activePlan();
  if (plan && app.pendingChanges) plan.revision = app.pendingChanges.to;
  app.pendingChanges = null;
  if (app.ui.dialog === "changes") app.ui.dialog = "";
}

let lastCheck = Date.now();
let timer: number | undefined;

function startRevalidation() {
  if (timer) return;
  timer = window.setInterval(() => void checkForUpdates(false), 15 * 60 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - lastCheck > 10 * 60 * 1000) void checkForUpdates(false);
  });
}

/** Neue Semester/Revisionen von der API holen. manual = vom Button ausgelöst. */
export async function checkForUpdates(manual: boolean) {
  if (app.refreshing) return;
  app.refreshing = true;
  lastCheck = Date.now();
  try {
    const r = await loadTerms();
    if (manual) {
      try {
        catalog = markRaw((await loadCatalog(true)).raw);
      } catch {
        /* Katalog aus dem Cache reicht */
      }
    }
    setTerms(r);
    if (r.source !== "network") {
      if (manual) toast("Keine Verbindung. Du siehst den zuletzt gespeicherten Stand.", { kind: "error" });
      return;
    }
    const ds = dataset.value;
    if (!ds) return;
    const term = app.terms.find((t) => t.name === ds.term.name);
    const latest = term?.revisions[0];
    if (!term || !latest) return;
    const newer = latest.pk !== ds.term.revisions[0].pk || latest.updatedDate !== ds.term.revisions[0].updatedDate;
    if (newer && manual) {
      await openRevision(term, latest);
      await reconcilePlan(activePlan());
    } else if (newer) {
      app.newRevision = { term: term.name, revision: latest.name };
    } else if (manual) {
      toast(`Alles aktuell: ${termLabel(term.name)} · ${latest.name}`, { kind: "success" });
    }
    if (manual && app.terms[0].name !== ds.term.name && app.terms[0].start > ds.term.start) {
      toast(`Neues Semester verfügbar: ${termLabel(app.terms[0].name)}`, { kind: "info" });
    }
  } catch (e) {
    if (manual) toast(describeError(e), { kind: "error" });
  } finally {
    app.refreshing = false;
  }
}

export async function loadNewRevision() {
  const info = app.newRevision;
  app.newRevision = null;
  const term = app.terms.find((t) => t.name === info?.term);
  if (!term) return;
  try {
    await openRevision(term, term.revisions[0]);
    await reconcilePlan(activePlan());
  } catch (e) {
    toast(describeError(e), { kind: "error" });
  }
}

export async function viewRevision(revision: Revision) {
  const term = currentTerm.value;
  if (!term) return;
  try {
    await openRevision(term, revision);
    if (revision.pk === term.revisions[0].pk) await reconcilePlan(activePlan());
  } catch (e) {
    toast(describeError(e), { kind: "error" });
  }
}

export async function selectTerm(name: string) {
  const term = app.terms.find((t) => t.name === name);
  if (!term || app.shared) return;
  const plan = activePlan();
  if (plan && plan.term !== name) {
    if (plan.items.length === 0 && plan.events.length === 0 && plan.extras.length === 0) {
      plan.term = name;
      plan.revision = "";
    } else {
      const existing = plansState.plans.filter((p) => p.term === name).sort((a, b) => b.updatedAt - a.updatedAt)[0];
      if (existing) {
        plansState.activeId = existing.id;
        toast(`Plan «${existing.name}» für ${termLabel(name)} geöffnet.`);
      } else {
        addPlan(newPlan(uniqueName(`Plan ${termLabel(name)}`), name, term.revisions[0].name));
        toast(`Neuer Plan für ${termLabel(name)} angelegt.`, { kind: "success" });
      }
    }
  }
  try {
    await openRevision(term, term.revisions[0]);
    await reconcilePlan(activePlan());
  } catch (e) {
    toast(describeError(e), { kind: "error" });
  }
}

export async function selectPlan(id: string) {
  plansState.activeId = id;
  const plan = activePlan();
  if (!plan) return;
  const ds = dataset.value;
  const term = app.terms.find((t) => t.name === plan.term);
  if (term && (!ds || ds.term.name !== term.name || ds.revision.pk !== term.revisions[0].pk)) {
    try {
      await openRevision(term, term.revisions[0]);
    } catch (e) {
      toast(describeError(e), { kind: "error" });
      return;
    }
  }
  await reconcilePlan(plan);
}

// ---------- Plan bearbeiten ----------

function guardReadOnly(): Plan | null {
  if (app.shared) {
    toast("Das ist ein geteilter Plan. Speichere ihn zuerst als eigenen Plan, um ihn zu bearbeiten.");
    return null;
  }
  return activePlan() ?? null;
}

export function offeringLabel(key: string): string {
  const [short, cls] = key.split("|");
  return `${short} (${cls})`;
}

export function toggleOffering(key: string) {
  const plan = guardReadOnly();
  const ds = dataset.value;
  if (!plan || !ds) return;
  if (plan.items.includes(key)) {
    const undo = removeItem(plan, key);
    toast(`${offeringLabel(key)} entfernt.`, { action: undo ? { label: "Rückgängig", run: undo } : undefined });
    return;
  }
  const o = ds.byKey.get(key);
  if (!o) return;
  const sameModule = plan.items.find((k) => k !== key && k.split("|")[0] === o.module.short);
  if (sameModule) {
    swapItem(plan, sameModule, key);
    toast(`Klasse gewechselt: ${offeringLabel(sameModule)} → ${o.className}.`, {
      action: { label: "Rückgängig", run: () => swapItem(plan, key, sameModule) },
    });
    return;
  }
  const clash = conflictsFor(o, entries.value);
  if (!addItem(plan, key)) return;
  if (clash.length > 0) {
    const names = [...new Set(clash.map((c) => c.offering?.module.short ?? c.event?.name ?? ""))].join(", ");
    toast(`${o.module.short} hinzugefügt, überschneidet sich aber mit ${names}.`, {
      kind: "error",
      action: { label: "Rückgängig", run: () => removeItem(plan, key) },
    });
  }
}

export function swapClass(from: string, to: string) {
  const plan = guardReadOnly();
  if (!plan) return;
  swapItem(plan, from, to);
  toast(`Gewechselt zu ${offeringLabel(to)}.`, { action: { label: "Rückgängig", run: () => swapItem(plan, to, from) } });
}

export function removeKey(key: string) {
  const plan = guardReadOnly();
  if (!plan) return;
  const undo = removeItem(plan, key);
  toast(`${offeringLabel(key)} entfernt.`, { action: undo ? { label: "Rückgängig", run: undo } : undefined });
}

/** Modul ohne Termine (Projekt, Thesis) in den Plan nehmen oder wieder entfernen. */
export function toggleExtra(short: string) {
  const plan = guardReadOnly();
  if (!plan) return;
  if (plan.extras.includes(short)) {
    const undo = removeExtra(plan, short);
    toast(`${short} entfernt.`, { action: undo ? { label: "Rückgängig", run: undo } : undefined });
    return;
  }
  addExtra(plan, short);
}

export function openEventDraft(partial: Partial<PersonalEvent> = {}) {
  if (!guardReadOnly()) return;
  app.ui.eventDraft = {
    isNew: !partial.id,
    event: {
      id: partial.id ?? "",
      name: partial.name ?? "",
      weekday: partial.weekday ?? 0,
      start: partial.start ?? 8 * 3600,
      end: partial.end ?? 9 * 3600,
    },
  };
}

// ---------- Geteilte Pläne ----------

export function saveSharedAsOwn() {
  const s = app.shared;
  if (!s) return;
  const plan = newPlan(uniqueName(s.name), s.term, s.revision, s.items, s.events, s.extras);
  addPlan(plan);
  closeShared();
  toast(`Als «${plan.name}» gespeichert.`, { kind: "success" });
  void selectPlan(plan.id);
}

export function closeShared() {
  app.shared = null;
  history.replaceState(null, "", location.pathname);
  const plan = activePlan();
  if (plan) void selectPlan(plan.id);
}

export function importShared(shared: SharedPlan) {
  const plan = newPlan(uniqueName(shared.name), shared.term || app.terms[0]?.name || "", shared.revision, shared.items, shared.events);
  addPlan(plan);
  void selectPlan(plan.id);
  toast(`Plan «${plan.name}» importiert (${plural(plan.items.length, "Klasse", "Klassen")}).`, { kind: "success" });
}

export { termLabel };
