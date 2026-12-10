<script setup lang="ts">
import { computed } from "vue";
import {
  app,
  conflicts,
  currentPlan,
  dataset,
  missingItems,
  offeringLabel,
  openEventDraft,
  plannedExtras,
  plannedOfferings,
  readOnly,
  removeKey,
  stats,
  swapClass,
  toggleExtra,
} from "../state/app";
import { prefs } from "../state/prefs";
import { DAYS_SHORT, durationHours, fmtRange, plural, termLongLabel } from "../domain/time";
import type { Module, Offering } from "../domain/types";
import WeekCalendar from "./WeekCalendar.vue";
import AgendaList from "./AgendaList.vue";
import Arrow from "./Arrow.vue";

/* Alle Module des Plans mit ECTS und MSP: Klassen (auch Blockwochen) und Module ohne Termine */
interface PlanRow {
  id: string;
  module: Module;
  where: string;
  offeringKey?: string;
}
const planRows = computed<PlanRow[]>(() => {
  const rows: PlanRow[] = plannedOfferings.value.map((o) => ({
    id: o.key,
    module: o.module,
    where: `Klasse ${o.className}${o.isBlock ? ", Blockwoche" : o.hasBlockPart ? ", mit Blockwoche" : ""}`,
    offeringKey: o.key,
  }));
  for (const m of plannedExtras.value) rows.push({ id: `extra:${m.short}`, module: m, where: "Ohne Termine" });
  return rows.sort((a, b) => a.module.short.localeCompare(b.module.short, "de"));
});
const mspShorts = computed(() => [...new Set(planRows.value.filter((r) => r.module.msp).map((r) => r.module.short))]);

const isEmpty = computed(
  () =>
    plannedOfferings.value.length === 0 && plannedExtras.value.length === 0 && (currentPlan.value?.events.length ?? 0) === 0,
);

const missing = computed(() =>
  missingItems.value.map((key) => {
    const short = key.split("|")[0];
    return { key, alternatives: dataset.value?.byModule.get(short) ?? [] };
  }),
);

const conflictText = computed(() =>
  conflicts.value
    .map(([a, b]) => {
      const n = (e: typeof a) => (e.offering ? e.offering.module.short : (e.event?.name ?? ""));
      return `${n(a)} und ${n(b)} (${DAYS_SHORT[a.weekday]})`;
    })
    .join(", "),
);

function slots(o: Offering): string {
  return o.weekly.map((s) => `${DAYS_SHORT[s.weekday]} ${fmtRange(s.start, s.end)}`).join(", ") || "Block";
}

function goToModules() {
  app.ui.mobileTab = "modules";
  requestAnimationFrame(() => document.getElementById("module-search")?.focus());
}
</script>

<template>
  <section class="planner" aria-labelledby="plan-title">
    <header class="plan-head">
      <div class="ph-meta">
        <p class="kicker"><span class="num">01</span>Stundenplan</p>
        <p class="meta">{{ dataset ? termLongLabel(dataset.term.name) : "" }}</p>
      </div>
      <div class="ph-main">
        <h1 id="plan-title" class="plan-title">{{ currentPlan?.name }}</h1>

        <dl class="stats">
          <div class="stat">
            <dt>ECTS</dt>
            <dd>
              {{ stats.ects }}<small v-if="stats.ectsUnknown" :title="`${plural(stats.ectsUnknown, 'Modul', 'Module')} ohne ECTS-Angabe`">+?</small>
            </dd>
          </div>
          <div class="stat">
            <dt>Module</dt>
            <dd>{{ stats.modules }}</dd>
          </div>
          <div class="stat">
            <dt>Std. pro Woche</dt>
            <dd>{{ durationHours(stats.hours * 3600) }}</dd>
          </div>
          <div class="stat">
            <dt>Tage vor Ort</dt>
            <dd>{{ stats.campusDays }}</dd>
          </div>
          <div class="stat" :class="{ bad: conflicts.length > 0 }" :title="conflictText || 'Keine Überschneidungen'">
            <dt>Konflikte</dt>
            <dd>{{ conflicts.length }}</dd>
          </div>
        </dl>
      </div>
    </header>

    <div class="toolbar no-print">
      <div class="seg" role="group" aria-label="Ansicht">
        <button type="button" :aria-pressed="prefs.view === 'week'" @click="prefs.view = 'week'">Woche</button>
        <button type="button" :aria-pressed="prefs.view === 'list'" @click="prefs.view = 'list'">Liste</button>
      </div>
      <span v-if="stats.mspCount" class="tag" :title="`Mit Modulschlussprüfung: ${mspShorts.join(', ')}`">
        {{ stats.mspCount }} × MSP
      </span>
      <span v-if="conflicts.length" class="tag signal" :title="conflictText">
        {{ plural(conflicts.length, "Überschneidung", "Überschneidungen") }}
      </span>
      <button v-if="!readOnly" type="button" class="btn sm add-event" @click="openEventDraft()">
        <span class="glyph" aria-hidden="true">+</span>Eigener Termin
      </button>
    </div>

    <!-- Klassen, die es in dieser Version nicht mehr gibt -->
    <section v-if="missing.length" class="notice" role="status" aria-labelledby="missing-title">
      <p id="missing-title" class="notice-title">
        <span class="sq" aria-hidden="true" />
        {{ plural(missing.length, "Klasse", "Klassen") }} aus deinem Plan {{ missing.length === 1 ? "fehlt" : "fehlen" }} in
        «{{ dataset?.revision.name }}»
      </p>
      <ul class="missing">
        <li v-for="m in missing" :key="m.key">
          <span class="m-label">{{ offeringLabel(m.key) }}</span>
          <div v-if="!readOnly" class="m-actions">
            <span v-if="m.alternatives.length" class="meta">Wechseln zu</span>
            <button
              v-for="alt in m.alternatives.slice(0, 3)"
              :key="alt.key"
              type="button"
              class="btn sm"
              :aria-label="`Zu Klasse ${alt.className} wechseln, ${slots(alt)}`"
              @click="swapClass(m.key, alt.key)"
            >
              {{ alt.className }} · {{ slots(alt) }}
            </button>
            <button type="button" class="btn sm quiet" @click="removeKey(m.key)">Entfernen</button>
          </div>
        </li>
      </ul>
    </section>

    <div class="view">
      <WeekCalendar v-if="prefs.view === 'week'" />
      <AgendaList v-else-if="!isEmpty" />

      <div v-if="isEmpty" class="empty" :class="{ overlay: prefs.view === 'week', peek: !!app.ui.previewKey }">
        <div class="empty-card">
          <h2 class="empty-title">Noch keine Module im Plan</h2>
          <ol class="steps">
            <li>
              <span class="num">01</span>
              <b>Modul suchen</b>
              <span class="step-text">Nach Name oder Kürzel suchen, Filter nach Tag und Zeit.</span>
            </li>
            <li>
              <span class="num">02</span>
              <b>Klasse übernehmen</b>
              <span class="step-text">Mit + hinzufügen. Überschneidungen werden sofort markiert.</span>
            </li>
            <li>
              <span class="num">03</span>
              <b>Teilen oder exportieren</b>
              <span class="step-text">Als Link oder als Kalenderdatei.</span>
            </li>
          </ol>
          <button type="button" class="btn primary" @click="goToModules">Module durchsuchen <Arrow /></button>
        </div>
      </div>
    </div>

    <section v-if="planRows.length" class="blocks" aria-labelledby="modules-title">
      <div class="blocks-meta">
        <h2 id="modules-title" class="kicker">Module im Plan</h2>
        <p class="meta">Blockwochen und Module ohne Termine stehen nicht im Wochenplan, zählen aber bei ECTS und MSP.</p>
      </div>
      <ul class="block-list">
        <li v-for="r in planRows" :key="r.id">
          <button v-if="r.offeringKey" type="button" class="block-row" @click="app.ui.selectedKey = r.offeringKey">
            <span class="b-short">{{ r.module.short }}</span>
            <span class="b-name">{{ r.module.name }}</span>
            <span class="b-meta">{{ r.where }}<template v-if="r.module.ects"> · {{ r.module.ects }} ECTS</template></span>
            <span class="b-msp"><span v-if="r.module.msp" class="tag" title="Modulschlussprüfung">MSP</span></span>
            <span class="b-end"><Arrow /></span>
          </button>
          <div v-else class="block-row extra">
            <span class="b-short">{{ r.module.short }}</span>
            <span class="b-name">{{ r.module.name }}</span>
            <span class="b-meta">{{ r.where }}<template v-if="r.module.ects"> · {{ r.module.ects }} ECTS</template></span>
            <span class="b-msp"><span v-if="r.module.msp" class="tag" title="Modulschlussprüfung">MSP</span></span>
            <span class="b-end">
              <button
                v-if="!readOnly"
                type="button"
                class="b-remove no-print"
                :aria-label="`${r.module.short} aus Plan entfernen`"
                title="Aus Plan entfernen"
                @click="toggleExtra(r.module.short)"
              >
                <span class="glyph" aria-hidden="true">×</span>
              </button>
            </span>
          </div>
        </li>
      </ul>
    </section>
  </section>
</template>

<style scoped>
.planner {
  /* Der Kalenderkopf klebt an der Oberkante des Scrollbereichs. Sticky rechnet ab dem
     Innenabstand des Scrollbereichs, darum wird dieser hier wieder abgezogen. */
  --sticky-top: calc(-1 * var(--s-6));
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: var(--s-6) var(--gutter) var(--s-7);
}
/* Schmal scrollt die ganze Seite: Kopf klebt unter der Kopfzeile */
@media (max-width: 980px) {
  .planner {
    --sticky-top: var(--masthead-h);
  }
}

/* Kopf: Metadaten links, Titel und Kennzahlen rechts */
.plan-head {
  display: grid;
  grid-template-columns: var(--meta-w) minmax(0, 1fr);
  column-gap: var(--s-5);
  row-gap: var(--s-3);
}
.ph-meta {
  display: grid;
  align-content: start;
  gap: var(--s-1);
  padding-top: 0.45em;
}
.plan-title {
  font-size: var(--fs-display);
  font-weight: var(--fw-display);
  line-height: var(--lh-display);
  letter-spacing: var(--track-display);
  overflow-wrap: anywhere;
}

/* Kennzahlen als horizontale Liste mit 1-px-Linien */
.stats {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  margin-top: var(--s-6);
  border-top: var(--rule-w) solid var(--rule-strong);
}
/* Label oben, Zahl unten: Zahlen stehen auf einer Linie, auch wenn ein Label umbricht */
.stat {
  display: grid;
  grid-template-rows: 1fr auto;
  gap: var(--s-2);
  min-width: 0;
  padding: var(--s-3) var(--s-3) 0;
  border-left: var(--rule-w) solid var(--rule);
}
.stat:first-child {
  padding-left: 0;
  border-left: 0;
}
.stat dt {
  font-size: var(--fs-sm);
  line-height: 1.25;
  color: var(--ink-3);
  text-wrap: balance;
}
.stat dd {
  font-size: var(--fs-num);
  font-weight: var(--fw-display);
  line-height: 1;
  letter-spacing: var(--track-head);
  font-variant-numeric: tabular-nums;
}
.stat dd small {
  margin-left: 2px;
  font-size: 0.45em;
  color: var(--ink-3);
  letter-spacing: 0;
}
.stat.bad dd {
  color: var(--signal-text);
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-3);
  margin-top: var(--s-7);
  margin-bottom: var(--s-3);
}
.add-event {
  margin-left: auto;
}

/* Fehlende Klassen */
.notice {
  display: grid;
  gap: var(--s-2);
  margin-bottom: var(--s-4);
  padding: var(--s-3) var(--s-4);
  background: var(--signal-tint);
  border-top: 2px solid var(--signal);
}
.notice-title {
  display: flex;
  align-items: baseline;
  gap: var(--s-2);
  font-size: var(--fs-ui);
  font-weight: var(--fw-strong);
}
.sq {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-mark);
  background: var(--signal);
}
.missing li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2) var(--s-3);
  padding-block: var(--s-2);
  border-top: var(--rule-w) solid color-mix(in srgb, var(--signal) 25%, transparent);
}
.m-label {
  font-weight: var(--fw-medium);
}
.m-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2);
}

.view {
  position: relative;
}

/* Leerer Plan: drei Schritte */
.empty {
  display: grid;
  place-items: start center;
  padding: var(--s-6) 0;
}
.empty.overlay {
  position: absolute;
  inset: 41px 0 0;
  padding: var(--s-7) var(--s-5);
  pointer-events: none;
}
.empty-card {
  pointer-events: auto;
  display: grid;
  justify-items: start;
  gap: var(--s-5);
  width: min(100%, 520px);
  padding: var(--s-5) var(--s-5) var(--s-5);
  border: var(--rule-w) solid var(--rule-strong);
  background: var(--surface);
  transition: opacity var(--t-fast) var(--ease);
}
/* Während der Vorschau beim Überfahren gibt der Hinweis den Kalender frei */
.empty.overlay.peek .empty-card {
  opacity: 0;
  pointer-events: none;
}
.empty-title {
  font-size: var(--fs-h2);
  font-weight: var(--fw-head);
}
.steps {
  display: grid;
  width: 100%;
  border-top: var(--rule-w) solid var(--rule);
}
.steps li {
  display: grid;
  grid-template-columns: 2.5rem minmax(0, 1fr);
  column-gap: var(--s-3);
  padding-block: var(--s-3);
  border-bottom: var(--rule-w) solid var(--rule);
}
.steps b {
  font-weight: var(--fw-strong);
}
.step-text {
  grid-column: 2;
  color: var(--ink-2);
  font-size: var(--fs-ui);
}

/* Blockwochen */
.blocks {
  display: grid;
  grid-template-columns: var(--meta-w) minmax(0, 1fr);
  column-gap: var(--s-5);
  row-gap: var(--s-3);
  margin-top: var(--s-7);
  padding-top: var(--s-3);
  border-top: var(--rule-w) solid var(--rule-strong);
}
.blocks-meta {
  display: grid;
  align-content: start;
  gap: var(--s-1);
}
/* Feste Breiten rechts, damit die MSP-Zeichen aller Zeilen untereinander stehen */
.block-row {
  display: grid;
  grid-template-columns: minmax(3.5rem, auto) minmax(0, 1fr) auto 2.75rem 2rem;
  align-items: baseline;
  column-gap: var(--s-3);
  width: 100%;
  min-height: var(--tap);
  padding: var(--s-2) 0;
  border: 0;
  border-bottom: var(--rule-w) solid var(--rule);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.block-list li:first-child .block-row {
  padding-top: 0;
}
button.block-row:hover .b-name {
  text-decoration: underline;
  text-underline-offset: 0.22em;
  text-decoration-thickness: 1px;
}
.block-row.extra {
  align-items: center;
  cursor: default;
}
.b-msp {
  display: flex;
  justify-content: flex-start;
}
.b-end {
  display: flex;
  justify-content: flex-end;
  align-self: center;
}
.b-remove {
  display: grid;
  place-items: center;
  width: 2rem;
  height: var(--tap);
  margin: calc(-1 * var(--s-2)) 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--ink-3);
  cursor: pointer;
}
.b-remove:hover {
  color: var(--ink);
}
.b-remove .glyph {
  font-size: 1.25rem;
  line-height: 1;
}
.b-short {
  font-weight: var(--fw-strong);
}
.b-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.b-meta {
  font-size: var(--fs-sm);
  color: var(--ink-3);
  white-space: nowrap;
}

@media (max-width: 720px) {
  .planner {
    padding-top: var(--s-5);
  }
  .plan-head,
  .blocks {
    grid-template-columns: minmax(0, 1fr);
  }
  .ph-meta {
    padding-top: 0;
  }
  /* Kennzahlen: drei oben, zwei unten, ohne Lücke */
  .stats {
    grid-template-columns: repeat(6, minmax(0, 1fr));
    margin-top: var(--s-5);
  }
  .stat {
    grid-column: span 2;
    padding-bottom: var(--s-3);
  }
  .stat:nth-child(n + 4) {
    grid-column: span 3;
    border-top: var(--rule-w) solid var(--rule);
  }
  .stat:nth-child(4) {
    padding-left: 0;
    border-left: 0;
  }
  .toolbar {
    margin-top: var(--s-5);
  }
  .add-event {
    margin-left: 0;
  }
  .empty.overlay {
    padding: var(--s-5) 0;
  }
  .empty-card {
    padding: var(--s-4);
  }
  .block-row {
    grid-template-columns: minmax(3rem, auto) minmax(0, 1fr) 2.75rem 2rem;
  }
  .block-row .b-meta {
    display: none;
  }
}
</style>
