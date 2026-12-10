<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import {
  app,
  conflicts,
  currentPlan,
  dataset,
  entries,
  plannedKeys,
  plannedModules,
  readOnly,
  stats,
  toggleExtra,
  toggleOffering,
} from "../state/app";
import { prefs } from "../state/prefs";
import {
  activeFilterCount,
  emptyFilters,
  searchModules,
  searchUnscheduled,
  semesterLabel,
  type Daypart,
  type Filters,
  type ModuleResult,
  type StudyMode,
} from "../domain/search";
import { conflictsFor } from "../domain/schedule";
import { DAYS_SHORT, fmtRange, plural } from "../domain/time";
import { hueFor } from "../domain/color";
import type { Offering } from "../domain/types";
import Arrow from "./Arrow.vue";

const PAGE = 30;
// Ungültige gespeicherte Werte fallen auf A bis Z zurück
const filters = reactive<Filters>({ ...emptyFilters(prefs.course), sort: prefs.sort === "semester" ? "semester" : "az" });
const showFilters = ref(false);
const limit = ref(PAGE);
const expanded = reactive(new Set<string>());
const sentinel = ref<HTMLElement | null>(null);
const searchEl = ref<HTMLInputElement | null>(null);

watch(
  () => filters.course,
  (c) => (prefs.course = c),
);
watch(
  () => filters.sort,
  (s) => (prefs.sort = s),
);

// Studiengang zurücksetzen, falls es ihn im gewählten Semester nicht gibt
watch(dataset, (ds) => {
  if (ds && filters.course && !ds.courses.includes(filters.course)) filters.course = "";
});

const completedSet = computed(() => new Set(prefs.completed));

const searchCtx = computed(() => ({
  planned: plannedKeys.value,
  plannedModules: plannedModules.value,
  entries: entries.value,
  completed: completedSet.value,
}));

const results = computed(() => {
  const ds = dataset.value;
  if (!ds) return [];
  return searchModules(ds, filters, searchCtx.value);
});

/* Module ohne Termine (Projekte, Thesis): eigene Gruppe über den Klassen. Zugeklappt, ausser bei
   einer Suche oder wenn sonst nichts passt; ein Klick auf den Kopf übersteuert das bis zur nächsten Suche. */
const extraResults = computed(() => {
  const ds = dataset.value;
  if (!ds) return [];
  return searchUnscheduled(ds, filters, searchCtx.value);
});
const plannedExtraSet = computed(() => new Set(currentPlan.value?.extras ?? []));
const extrasPref = ref<boolean | null>(null);
const extrasOpen = computed(() => extrasPref.value ?? (filters.query.trim() !== "" || results.value.length === 0));
const extrasLimit = ref(PAGE);

watch(
  () => filters.query,
  () => {
    extrasPref.value = null;
  },
);

watch(
  () => JSON.stringify(filters),
  () => {
    limit.value = PAGE;
    extrasLimit.value = PAGE;
  },
);

const visible = computed(() => results.value.slice(0, limit.value));

/* Bei Sortierung nach Semester: sichtbare Module in Gruppen mit Überschrift.
   Gibt es die Gruppe «Ohne Termine», bekommt auch die einfache Liste einen Kopf. */
const groups = computed(() => {
  if (filters.sort !== "semester") {
    const label = extraResults.value.length && results.value.length ? "Mit Terminen" : "";
    return [{ id: "all", label, count: results.value.length, items: visible.value }];
  }
  const counts = new Map<number, number>();
  for (const r of results.value) counts.set(r.semester, (counts.get(r.semester) ?? 0) + 1);
  const out: Array<{ id: string; label: string; count: number; items: ModuleResult[] }> = [];
  for (const r of visible.value) {
    const last = out.at(-1);
    if (last && last.id === String(r.semester)) last.items.push(r);
    else out.push({ id: String(r.semester), label: semesterLabel(r.semester), count: counts.get(r.semester) ?? 0, items: [r] });
  }
  return out;
});
const classCount = computed(() => results.value.reduce((n, r) => n + r.offerings.length, 0));
const filterCount = computed(() => activeFilterCount(filters));
const hiddenCompleted = computed(() => (filters.hideCompleted ? prefs.completed.length : 0));

const ectsOptions = computed(() => {
  const ds = dataset.value;
  if (!ds) return [];
  const counts = new Map<number, number>();
  for (const o of ds.offerings) if (o.module.ects) counts.set(o.module.ects, (counts.get(o.module.ects) ?? 0) + 1);
  return [...counts.entries()]
    .filter(([, n]) => n >= 3)
    .map(([e]) => e)
    .sort((a, b) => a - b);
});

const dayparts: Array<{ id: Daypart; label: string; hint: string }> = [
  { id: "morning", label: "Vormittag", hint: "Beginn vor 12 Uhr" },
  { id: "afternoon", label: "Nachmittag", hint: "Beginn 12 bis 17 Uhr" },
  { id: "evening", label: "Abend", hint: "Beginn ab 17 Uhr" },
];
const modes: Array<{ id: StudyMode; label: string }> = [
  { id: "any", label: "Alle" },
  { id: "fulltime", label: "Vollzeit" },
  { id: "parttime", label: "Berufsbegleitend" },
];

/** Schweizer Tausendertrennung: 1’034 */
function num(n: number): string {
  return n.toLocaleString("de-CH");
}

function toggleIn<T>(list: T[], v: T) {
  const i = list.indexOf(v);
  if (i >= 0) list.splice(i, 1);
  else list.push(v);
}

function resetFilters() {
  Object.assign(filters, emptyFilters(filters.course), { query: filters.query, sort: filters.sort });
}

function clearQuery() {
  filters.query = "";
  searchEl.value?.focus();
}

function times(o: Offering): string {
  if (o.weekly.length === 0) return "Blockwoche";
  const t = o.weekly.map((s) => `${DAYS_SHORT[s.weekday]} ${fmtRange(s.start, s.end)}`).join(" · ");
  return o.hasBlockPart ? `${t} · + Block` : t;
}

function clashes(o: Offering) {
  if (plannedKeys.value.has(o.key)) return [];
  // Wechsel innerhalb desselben Moduls zählt nicht als Konflikt
  const sameModule = new Set([...plannedKeys.value].filter((k) => k.startsWith(`${o.module.short}|`)));
  return conflictsFor(o, entries.value, sameModule);
}

function clashLabel(o: Offering): string {
  return [...new Set(clashes(o).map((c) => c.offering?.module.short ?? c.event?.name ?? ""))].join(", ");
}

function preview(key: string | null) {
  app.ui.previewKey = key;
}

let observer: IntersectionObserver | undefined;
onMounted(() => {
  observer = new IntersectionObserver(
    (list) => {
      if (list.some((e) => e.isIntersecting) && limit.value < results.value.length) limit.value += PAGE;
    },
    { rootMargin: "400px" },
  );
  if (sentinel.value) observer.observe(sentinel.value);
});
watch(sentinel, (el, old) => {
  if (old) observer?.unobserve(old);
  if (el) observer?.observe(el);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <section class="browser" aria-labelledby="browser-title">
    <div class="controls" :class="{ open: showFilters }">
      <div class="head">
        <h2 id="browser-title" class="kicker"><span class="num">02</span>Module</h2>
        <p class="meta tabular" aria-live="polite">
          {{ num(results.length) }} {{ results.length === 1 ? "Modul" : "Module" }} ·
          {{ num(classCount) }} {{ classCount === 1 ? "Klasse" : "Klassen" }}
        </p>
      </div>

      <div class="search">
        <input
          id="module-search"
          ref="searchEl"
          v-model="filters.query"
          class="search-input"
          type="search"
          placeholder="Kürzel, Name, Dozent:in, Raum"
          aria-label="Module durchsuchen"
          autocomplete="off"
          spellcheck="false"
        />
        <button v-if="filters.query" type="button" class="clear" aria-label="Suche leeren" @click="clearQuery">
          <span class="glyph" aria-hidden="true">×</span>
        </button>
        <kbd v-else class="kbd" aria-hidden="true">/</kbd>
      </div>

      <div class="row">
        <label class="sr-only" for="course-select">Studiengang</label>
        <select id="course-select" v-model="filters.course" class="select course">
          <option value="">Alle Studiengänge</option>
          <option v-for="c in dataset?.courses ?? []" :key="c" :value="c">{{ c }}</option>
        </select>
        <button
          type="button"
          class="btn filter-btn"
          :class="{ ink: showFilters }"
          :aria-expanded="showFilters"
          aria-controls="filter-panel"
          @click="showFilters = !showFilters"
        >
          Filter
          <span v-if="filterCount" class="count-tag tabular">{{ filterCount }}</span>
          <Arrow :dir="showFilters ? 'up' : 'down'" />
        </button>
      </div>

      <div class="quick" role="group" aria-label="Schnellfilter">
        <button
          type="button"
          class="toggle"
          :aria-pressed="filters.conflictFree"
          title="Nur Klassen, die nicht mit deinem Plan kollidieren"
          @click="filters.conflictFree = !filters.conflictFree"
        >
          Passt in meinen Plan
        </button>
        <button type="button" class="toggle" :aria-pressed="filters.hidePlanned" @click="filters.hidePlanned = !filters.hidePlanned">
          Geplante ausblenden
        </button>
        <div class="seg sort" role="group" aria-label="Sortierung">
          <button type="button" :aria-pressed="filters.sort === 'az'" @click="filters.sort = 'az'">A bis Z</button>
          <button type="button" :aria-pressed="filters.sort === 'semester'" @click="filters.sort = 'semester'">Semester</button>
        </div>
      </div>

      <div v-if="showFilters" id="filter-panel" class="filters">
        <div class="frow" role="group" aria-labelledby="f-days">
          <span id="f-days" class="f-label">Wochentag</span>
          <div class="toggles">
            <button
              v-for="d in [0, 1, 2, 3, 4, 5]"
              :key="d"
              type="button"
              class="toggle"
              :aria-pressed="filters.days.includes(d)"
              @click="toggleIn(filters.days, d)"
            >
              {{ DAYS_SHORT[d] }}
            </button>
          </div>
        </div>
        <div class="frow" role="group" aria-labelledby="f-time">
          <span id="f-time" class="f-label">Tageszeit</span>
          <div class="toggles">
            <button
              v-for="p in dayparts"
              :key="p.id"
              type="button"
              class="toggle"
              :title="p.hint"
              :aria-pressed="filters.dayparts.includes(p.id)"
              @click="toggleIn(filters.dayparts, p.id)"
            >
              {{ p.label }}
            </button>
          </div>
        </div>
        <div v-if="ectsOptions.length" class="frow" role="group" aria-labelledby="f-ects">
          <span id="f-ects" class="f-label">ECTS</span>
          <div class="toggles">
            <button
              v-for="e in ectsOptions"
              :key="e"
              type="button"
              class="toggle tabular"
              :aria-pressed="filters.ects.includes(e)"
              @click="toggleIn(filters.ects, e)"
            >
              {{ e }}
            </button>
          </div>
        </div>
        <div class="frow" role="group" aria-labelledby="f-mode">
          <span id="f-mode" class="f-label">Studienform</span>
          <div class="toggles">
            <button
              v-for="m in modes"
              :key="m.id"
              type="button"
              class="toggle"
              :aria-pressed="filters.studyMode === m.id"
              @click="filters.studyMode = m.id"
            >
              {{ m.label }}
            </button>
          </div>
        </div>
        <div class="frow" role="group" aria-labelledby="f-props">
          <span id="f-props" class="f-label">Eigenschaften</span>
          <div class="toggles">
            <button type="button" class="toggle" :aria-pressed="filters.mspOnly" @click="filters.mspOnly = !filters.mspOnly">
              Mit MSP
            </button>
            <button type="button" class="toggle" :aria-pressed="filters.englishOnly" @click="filters.englishOnly = !filters.englishOnly">
              Englisch
            </button>
            <button type="button" class="toggle" :aria-pressed="filters.blockOnly" @click="filters.blockOnly = !filters.blockOnly">
              Blockmodul
            </button>
            <button
              type="button"
              class="toggle"
              :aria-pressed="filters.hideCompleted"
              @click="filters.hideCompleted = !filters.hideCompleted"
            >
              Absolvierte ausblenden
            </button>
          </div>
        </div>
        <div class="filter-foot">
          <button type="button" class="btn sm quiet" :disabled="filterCount === 0" @click="resetFilters">
            Filter zurücksetzen
          </button>
        </div>
      </div>
    </div>

    <!-- Module ohne Termine (Projekte, Thesis): zählen bei ECTS und MSP, stehen nicht im Kalender -->
    <section v-if="extraResults.length" class="group" aria-labelledby="extras-title">
      <header class="group-head">
        <h3 id="extras-title" class="group-title">Ohne Termine</h3>
        <button
          type="button"
          class="x-toggle meta tabular"
          :aria-expanded="extrasOpen"
          aria-controls="extras-list"
          @click="extrasPref = !extrasOpen"
        >
          {{ plural(extraResults.length, "Modul", "Module") }} <Arrow :dir="extrasOpen ? 'up' : 'down'" />
        </button>
      </header>
      <div v-if="extrasOpen" id="extras-list">
        <p class="x-note">
          Projekte, Thesis und Module ohne Stundenplan in diesem Semester. Sie zählen bei ECTS und MSP, stehen aber nicht im
          Kalender.
        </p>
        <ol class="results">
          <li v-for="m in extraResults.slice(0, extrasLimit)" :key="m.short">
            <article class="module mod-color" :style="{ '--hue': String(hueFor(m.short)) }">
              <header class="m-head">
                <p class="m-code">
                  <span class="m-short">{{ m.short }}</span>
                  <span v-if="m.ects" class="m-ects tabular">{{ m.ects }} ECTS</span>
                  <span v-if="m.msp" class="tag" title="Modulschlussprüfung">MSP</span>
                </p>
                <h4 class="m-name">{{ m.name }}</h4>
              </header>
              <div class="orow" :class="{ planned: plannedExtraSet.has(m.short) }">
                <p class="o-main x-main">
                  <span class="o-class">Extra</span>
                  <span class="o-time">Keine Termine in diesem Semester</span>
                </p>
                <button
                  v-if="!readOnly"
                  type="button"
                  class="add"
                  :aria-pressed="plannedExtraSet.has(m.short)"
                  :aria-label="plannedExtraSet.has(m.short) ? `${m.short} aus Plan entfernen` : `${m.short} zum Plan hinzufügen`"
                  :title="plannedExtraSet.has(m.short) ? 'Aus Plan entfernen' : 'Zum Plan hinzufügen'"
                  @click="toggleExtra(m.short)"
                >
                  <span class="glyph" aria-hidden="true">{{ plannedExtraSet.has(m.short) ? "−" : "+" }}</span>
                </button>
              </div>
            </article>
          </li>
        </ol>
        <button v-if="extraResults.length > extrasLimit" type="button" class="more x-more" @click="extrasLimit = extraResults.length">
          Alle {{ num(extraResults.length) }} zeigen <Arrow dir="down" />
        </button>
      </div>
    </section>

    <section v-for="g in groups" :key="g.id" class="group" :aria-label="g.label || undefined">
      <header v-if="g.label" class="group-head">
        <h3 class="group-title">{{ g.label }}</h3>
        <span class="meta tabular">{{ plural(g.count, "Modul", "Module") }}</span>
      </header>
    <ol class="results">
      <li v-for="r in g.items" :key="r.module.short">
        <article class="module mod-color" :style="{ '--hue': String(hueFor(r.module.short)) }">
          <header class="m-head">
            <p class="m-code">
              <span class="m-short">{{ r.module.short }}</span>
              <span v-if="r.module.ects" class="m-ects tabular">{{ r.module.ects }} ECTS</span>
              <span v-if="r.module.msp" class="tag" title="Modulschlussprüfung">MSP</span>
            </p>
            <component :is="g.label ? 'h4' : 'h3'" class="m-name">{{ r.module.name }}</component>
          </header>
          <ul class="offerings">
            <li
              v-for="o in expanded.has(r.module.short) ? r.offerings : r.offerings.slice(0, 3)"
              :key="o.key"
              class="orow"
              :class="{ planned: plannedKeys.has(o.key), clash: clashes(o).length > 0 }"
              @mouseenter="preview(o.key)"
              @mouseleave="preview(null)"
              @focusin="preview(o.key)"
              @focusout="preview(null)"
            >
              <button
                type="button"
                class="o-main"
                :aria-label="`Details zu ${o.module.short} Klasse ${o.className}`"
                @click="app.ui.selectedKey = o.key"
              >
                <span class="o-class">{{ o.className }}</span>
                <span class="o-time tabular">{{ times(o) }}</span>
                <span class="o-meta">
                  <template v-if="o.rooms.length">{{ o.rooms.slice(0, 2).join(", ") }}</template>
                  <template v-if="o.rooms.length && o.lecturers.length"> · </template>
                  <template v-if="o.lecturers.length">{{ o.lecturers.slice(0, 2).map((l) => l.name).join(", ") }}<template v-if="o.lecturers.length > 2"> +{{ o.lecturers.length - 2 }}</template></template>
                  <span v-if="o.flags.english" class="tag">EN</span>
                  <span v-if="o.flags.partTime" class="tag">bb</span>
                  <span v-if="o.type === 'online'" class="tag">online</span>
                </span>
                <span v-if="clashes(o).length" class="o-clash">Überschneidung mit {{ clashLabel(o) }}</span>
              </button>
              <button
                v-if="!readOnly"
                type="button"
                class="add"
                :aria-pressed="plannedKeys.has(o.key)"
                :aria-label="plannedKeys.has(o.key) ? `${o.module.short} ${o.className} aus Plan entfernen` : `${o.module.short} ${o.className} zum Plan hinzufügen`"
                :title="plannedKeys.has(o.key) ? 'Aus Plan entfernen' : 'Zum Plan hinzufügen'"
                @click="toggleOffering(o.key)"
              >
                <span class="glyph" aria-hidden="true">{{ plannedKeys.has(o.key) ? "−" : "+" }}</span>
              </button>
            </li>
          </ul>
          <button
            v-if="r.offerings.length > 3 && !expanded.has(r.module.short)"
            type="button"
            class="more"
            @click="expanded.add(r.module.short)"
          >
            {{ plural(r.offerings.length - 3, "weitere Klasse", "weitere Klassen") }} <Arrow dir="down" />
          </button>
          <p v-else-if="r.totalOfferings > r.offerings.length" class="filtered-note">
            {{ plural(r.totalOfferings - r.offerings.length, "weitere Klasse", "weitere Klassen") }} durch Filter ausgeblendet
          </p>
        </article>
      </li>
    </ol>
    </section>

    <div v-if="results.length > visible.length" ref="sentinel" class="load-more">
      <button type="button" class="btn quiet" @click="limit += PAGE">
        Weitere {{ Math.min(PAGE, results.length - visible.length) }} von {{ num(results.length - visible.length) }} laden
        <Arrow dir="down" />
      </button>
    </div>

    <div v-if="dataset && results.length === 0 && extraResults.length === 0" class="empty">
      <h3 class="empty-title">Keine passenden Module</h3>
      <p class="meta">
        <template v-if="filters.query">Kein Treffer für «{{ filters.query }}»</template>
        <template v-else>Kein Modul erfüllt alle Filter</template>
        <template v-if="filters.course"> in {{ filters.course }}</template>.
      </p>
      <div class="empty-actions">
        <button v-if="filters.course" type="button" class="btn sm" @click="filters.course = ''">In allen Studiengängen suchen</button>
        <button
          v-if="filterCount || filters.conflictFree"
          type="button"
          class="btn sm"
          @click="
            resetFilters();
            filters.conflictFree = false;
          "
        >
          Filter zurücksetzen
        </button>
      </div>
    </div>

    <footer class="foot">
      <p v-if="hiddenCompleted">{{ plural(hiddenCompleted, "absolviertes Modul", "absolvierte Module") }} ausgeblendet.</p>
      <p>Teil des <a href="../">Study Hub</a>, unabhängig von der Hochschule. Stundenpläne aus der öffentlichen Modulplaner-API, ohne Gewähr.</p>
    </footer>

    <!-- Mobile: Zusammenfassung, damit man beim Suchen den Plan nicht aus den Augen verliert -->
    <div class="mobile-summary no-print">
      <span class="tabular"><b>{{ stats.ects }}</b> ECTS · {{ plural(stats.modules, "Modul", "Module") }}</span>
      <span v-if="conflicts.length" class="tag signal">{{ plural(conflicts.length, "Konflikt", "Konflikte") }}</span>
      <button type="button" class="btn sm ink" @click="app.ui.mobileTab = 'plan'">Plan ansehen <Arrow /></button>
    </div>
  </section>
</template>

<style scoped>
.browser {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

/* Suche und Filter bleiben beim Scrollen unter der Kopfzeile stehen */
.controls {
  position: sticky;
  top: var(--masthead-h);
  z-index: 5;
  display: grid;
  gap: var(--s-3);
  padding: var(--s-6) var(--gutter) var(--s-3);
  background: var(--surface-alt);
  border-bottom: var(--rule-w) solid var(--rule);
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--s-1) var(--s-3);
}

/* Grosses Suchfeld mit Linie statt Kasten */
.search {
  position: relative;
}
.search-input {
  width: 100%;
  min-height: 52px;
  padding: 0 44px 0 0;
  border: 0;
  border-bottom: var(--rule-w) solid var(--ink);
  border-radius: 0;
  background: transparent;
  color: var(--ink);
  font-size: 1.25rem;
  letter-spacing: var(--track-head);
  appearance: none;
}
.search-input::placeholder {
  color: var(--ink-3);
  opacity: 1;
}
.search-input::-webkit-search-cancel-button {
  appearance: none;
}
.search-input:focus {
  outline: none;
  border-bottom-width: 2px;
}
.search-input:focus-visible {
  outline: none;
}
.kbd,
.clear {
  position: absolute;
  right: 0;
  top: 50%;
  transform: translateY(-50%);
}
.search-input:focus ~ .kbd {
  display: none;
}
/* Tastenkürzel nur zeigen, wo es eine Tastatur gibt */
@media (hover: none) and (pointer: coarse) {
  .kbd {
    display: none;
  }
}
.clear {
  display: grid;
  place-items: center;
  width: var(--tap);
  height: var(--tap);
  margin-right: -10px;
  border: 0;
  background: transparent;
  color: var(--ink);
  cursor: pointer;
}
.clear:hover {
  background: var(--tint);
}

.row {
  display: flex;
  gap: var(--s-2);
}
.course {
  flex: 1;
  min-width: 0;
}
.filter-btn {
  flex: none;
}
.count-tag {
  display: inline-grid;
  place-items: center;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: var(--radius-tag);
  background: var(--accent);
  color: var(--on-accent);
  font-size: var(--fs-xs);
  line-height: 1;
}
.quick {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
}
.sort {
  margin-left: auto;
}

/* Gruppenkopf bei Sortierung nach Semester */
.group-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--s-3);
  margin: var(--s-5) var(--gutter) 0;
  padding: var(--s-2) 0;
  border-top: var(--rule-w) solid var(--rule-strong);
}
.group:first-of-type .group-head {
  margin-top: var(--s-2);
}
.group-title {
  font-size: var(--fs-ui);
  font-weight: var(--fw-strong);
}
/* Gruppe «Ohne Termine»: Kopf klappt auf und zu */
.x-toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  min-height: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}
.x-toggle:hover {
  color: var(--ink);
}
.x-note {
  margin: 0 var(--gutter) var(--s-2);
  color: var(--ink-3);
  font-size: var(--fs-xs);
}
.x-main {
  cursor: default;
}
.x-more {
  width: calc(100% - 2 * var(--gutter));
  margin: 0 var(--gutter);
}

/* Filter: Bezeichnung links, Auswahl rechts, Zeilen durch Linien getrennt */
.filters {
  border-top: var(--rule-w) solid var(--rule);
  animation: reveal var(--t-med) var(--ease);
}
.frow {
  display: grid;
  grid-template-columns: 7rem minmax(0, 1fr);
  column-gap: var(--s-3);
  align-items: start;
  padding-block: var(--s-2);
  border-bottom: var(--rule-w) solid var(--rule);
}
.f-label {
  padding-top: 7px;
  font-size: var(--fs-sm);
  color: var(--ink-3);
}
.toggles {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.filter-foot {
  display: flex;
  justify-content: flex-end;
  padding-top: var(--s-2);
}
@keyframes reveal {
  from {
    opacity: 0;
  }
}

/* Ergebnisliste: Module durch Linien in Schriftfarbe getrennt, Klassen durch feine Linien */
.results {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  padding: 0 var(--gutter);
}
.module {
  padding: var(--s-3) 0 var(--s-4);
  border-top: var(--rule-w) solid var(--rule-strong);
}
.results > li:first-child .module {
  border-top: 0;
}
.m-head {
  display: grid;
  gap: 2px;
  margin-bottom: var(--s-2);
}
.m-code {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2);
  font-size: var(--fs-sm);
}
.m-short {
  font-weight: var(--fw-strong);
}
.m-ects {
  color: var(--ink-3);
}
.m-name {
  font-size: var(--fs-h3);
  font-weight: var(--fw-head);
  line-height: 1.2;
  letter-spacing: var(--track-head);
}

.orow {
  display: flex;
  align-items: stretch;
  border-top: var(--rule-w) solid var(--rule);
  transition: background-color var(--t-fast) var(--ease);
}
.orow:hover {
  background: var(--tint);
}
.orow.planned {
  background: var(--surface);
}
.o-main {
  flex: 1;
  display: grid;
  grid-template-columns: 4.25rem minmax(0, 1fr);
  column-gap: var(--s-3);
  row-gap: 2px;
  align-items: baseline;
  min-width: 0;
  padding: var(--s-2) var(--s-2) var(--s-2) 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.orow.planned .o-main {
  padding-left: var(--s-2);
}
.o-class {
  font-size: var(--fs-sm);
  font-weight: var(--fw-strong);
  overflow-wrap: anywhere;
}
.o-time {
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
}
.o-meta {
  grid-column: 2;
  overflow: hidden;
  color: var(--ink-3);
  font-size: var(--fs-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.o-meta .tag {
  height: 16px;
  margin-left: 6px;
  padding: 0 4px;
  font-size: 10.5px;
}
.o-clash {
  grid-column: 2;
  color: var(--signal-text);
  font-size: var(--fs-xs);
  font-weight: var(--fw-medium);
}
/* Hinzufügen: Quadrat mit + bzw. gefüllt mit − (Touch-Ziel 44 × 44) */
.add {
  flex: none;
  display: grid;
  place-items: center;
  align-self: center;
  width: var(--tap);
  height: var(--tap);
  margin: var(--s-1) 0;
  border: var(--rule-w) solid var(--ink);
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink);
  cursor: pointer;
  transition:
    background-color var(--t-fast) var(--ease),
    color var(--t-fast) var(--ease);
}
.add:hover {
  background: var(--tint-strong);
}
.add[aria-pressed="true"] {
  background: var(--mod-bg);
  border-color: var(--mod-bg);
  color: var(--mod-fg);
}
.add .glyph {
  font-size: 1.375rem;
}
.more {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  min-height: 36px;
  padding: 0;
  border: 0;
  border-top: var(--rule-w) solid var(--rule);
  width: 100%;
  background: transparent;
  color: var(--ink);
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  cursor: pointer;
}
.more:hover {
  text-decoration: underline;
  text-underline-offset: 0.22em;
  text-decoration-thickness: 1px;
}
.filtered-note {
  padding-top: var(--s-2);
  border-top: var(--rule-w) solid var(--rule);
  color: var(--ink-3);
  font-size: var(--fs-xs);
}

.load-more {
  padding: var(--s-2) var(--gutter);
}
.load-more .btn {
  padding-left: 0;
}
.empty {
  display: grid;
  justify-items: start;
  gap: var(--s-2);
  padding: var(--s-6) var(--gutter);
}
.empty-title {
  font-size: var(--fs-h2);
}
.empty-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
  margin-top: var(--s-2);
}
.foot {
  display: grid;
  gap: var(--s-1);
  margin-top: auto;
  padding: var(--s-6) var(--gutter) var(--s-5);
  color: var(--ink-3);
  font-size: var(--fs-xs);
}
.mobile-summary {
  display: none;
}

@media (max-width: 980px) {
  .controls {
    padding-top: var(--s-5);
  }
  /* Offenes Filterfeld scrollt mit, damit es nie höher als der Bildschirm klebt */
  .controls.open {
    position: relative;
    top: 0;
  }
  .mobile-summary {
    position: sticky;
    bottom: calc(var(--tabs-h) + env(safe-area-inset-bottom));
    z-index: 6;
    display: flex;
    align-items: center;
    gap: var(--s-2);
    padding: var(--s-2) var(--gutter);
    background: var(--surface);
    border-top: var(--rule-w) solid var(--rule-strong);
    font-size: var(--fs-sm);
  }
  .mobile-summary .btn {
    margin-left: auto;
  }
  .foot {
    padding-bottom: var(--s-4);
  }
}
@media (max-width: 420px) {
  .frow {
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--s-1);
  }
  .f-label {
    padding-top: 0;
  }
}
</style>
