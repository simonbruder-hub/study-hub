<script setup lang="ts">
import { computed } from "vue";
import { LIVE } from "../data/api";
import Arrow from "./Arrow.vue";
import { app, checkForUpdates, currentTerm, dataset, isLatestRevision, readOnly, selectTerm } from "../state/app";
import { appearance, designs, SCHEME_LABEL, setDesign, setScheme, type Scheme } from "../state/appearance";
import type { DesignId } from "../styles/designs";
import { fmtRelative, termLabel } from "../domain/time";

const SCHEMES: Scheme[] = ["auto", "light", "dark"];

/** Wie frisch die Daten sind. Im Build holt eine GitHub Action sie stündlich; nach 3 Stunden gelten sie als alt. */
const status = computed(() => {
  const at = app.termsFetchedAt;
  if (app.termsSource === "cache")
    return { fact: "Daten", tone: "warn", label: "Offline", title: `Gespeicherter Stand von ${fmtRelative(at)}` };
  if (app.termsSource === "snapshot" || dataset.value?.source === "snapshot")
    return { fact: "Quelle", tone: "warn", label: "Datei", title: "Abgelegte Daten aus daten/ (npm run planer:daten)" };
  if (LIVE)
    return { fact: "Quelle", tone: "ok", label: "Live", title: `Direkt von der Modulplaner-API, geprüft ${fmtRelative(at)}` };
  const old = Date.now() - at > 3 * 3600 * 1000;
  return {
    fact: "Abgeholt",
    tone: old ? "warn" : "ok",
    label: at ? fmtRelative(at) : "unbekannt",
    title: old
      ? "Die stündliche Aktualisierung ist ausgeblieben"
      : "Die Stundenpläne werden stündlich bei der Modulplaner-API abgeholt",
  };
});

function onTerm(e: Event) {
  void selectTerm((e.target as HTMLSelectElement).value);
}
function onDesign(e: Event) {
  setDesign((e.target as HTMLSelectElement).value as DesignId);
}
</script>

<template>
  <header class="masthead no-print">
    <div class="cell brand">
      <a class="hub" href="../" title="Zurück zum Study Hub" aria-label="Zurück zum Study Hub">
        <Arrow dir="left" class="hub-arrow" />
        <span class="hub-text">Study Hub</span>
      </a>
      <span class="hub-sep" aria-hidden="true">/</span>
      <span class="wordmark">Semesterplaner</span>
    </div>
    <nav v-if="app.phase === 'ready'" class="cell nav" aria-label="Plan">
      <button type="button" class="nav-item" aria-haspopup="dialog" @click="app.ui.dialog = 'plans'">Pläne</button>
      <button type="button" class="nav-item" aria-haspopup="dialog" @click="app.ui.dialog = 'share'">Teilen</button>
      <button type="button" class="nav-item" aria-haspopup="dialog" @click="app.ui.dialog = 'export'">Export</button>
    </nav>
  </header>

  <div class="statusbar no-print">
    <div class="cell facts">
      <template v-if="app.phase === 'ready'">
        <div class="fact">
          <label class="fact-label" for="term-select">Semester</label>
          <select
            id="term-select"
            class="fact-select"
            :value="currentTerm?.name"
            :disabled="readOnly || app.loadingDataset"
            @change="onTerm"
          >
            <option v-for="t in app.terms" :key="t.pk" :value="t.name">{{ termLabel(t.name) }}</option>
          </select>
        </div>

        <div class="fact">
          <span id="rev-label" class="fact-label">Datenstand</span>
          <button
            type="button"
            class="fact-btn"
            aria-haspopup="dialog"
            aria-describedby="rev-label"
            :title="isLatestRevision ? 'Neueste Stundenplan-Version' : 'Du siehst eine ältere Version'"
            @click="app.ui.dialog = 'revisions'"
          >
            <span class="tabular">{{ dataset?.revision.name }}</span>
            <span v-if="!isLatestRevision" class="tag signal">älter</span>
          </button>
        </div>

        <div class="fact">
          <span class="fact-label">{{ status.fact }}</span>
          <button
            type="button"
            class="fact-btn"
            :title="`${status.title}. Klicken zum Prüfen.`"
            :aria-label="`${status.fact}: ${status.label}. Jetzt auf neue Daten prüfen`"
            :disabled="app.refreshing"
            @click="checkForUpdates(true)"
          >
            <span class="dot" :class="status.tone" aria-hidden="true" />
            {{ status.label }}
            <span class="fact-action">{{ app.refreshing ? "prüft …" : "prüfen" }}</span>
          </button>
        </div>
      </template>
    </div>

    <div class="cell prefs">
      <div v-if="designs.length > 1" class="fact">
        <label class="fact-label" for="design-select">Design</label>
        <select id="design-select" class="fact-select" :value="appearance.design" @change="onDesign">
          <option v-for="d in designs" :key="d.id" :value="d.id">{{ d.name }}</option>
        </select>
      </div>
      <div class="fact">
        <span id="scheme-label" class="fact-label">Darstellung</span>
        <div class="seg" role="group" aria-labelledby="scheme-label">
          <button
            v-for="s in SCHEMES"
            :key="s"
            type="button"
            :aria-pressed="appearance.scheme === s"
            @click="setScheme(s)"
          >
            {{ SCHEME_LABEL[s] }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Kopfzeile und Statuszeile teilen das Raster der Arbeitsfläche (App.vue) */
.masthead,
.statusbar {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--modules-w);
}
.cell {
  display: flex;
  align-items: center;
  min-width: 0;
  padding: 0 var(--gutter);
}

.masthead {
  position: sticky;
  top: 0;
  z-index: var(--z-sticky);
  height: var(--masthead-h);
  background: var(--surface);
  border-bottom: var(--rule-w) solid var(--rule-strong);
}
.hub {
  display: inline-flex;
  align-items: center;
  min-height: var(--tap);
  color: var(--ink-2);
  font-size: var(--fs-ui);
  font-weight: var(--fw-medium);
  text-decoration: none;
  white-space: nowrap;
}
.hub:hover {
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 0.35em;
}
.hub-sep {
  margin: 0 var(--s-2);
  color: var(--ink-3);
}
.hub-arrow {
  display: none;
  width: 1.25rem;
  height: 1.25rem;
}
.wordmark {
  font-size: 1.0625rem;
  font-weight: var(--fw-strong);
  letter-spacing: -0.02em;
  white-space: nowrap;
}
.nav {
  gap: var(--s-1);
  padding-left: calc(var(--gutter) - var(--s-3));
  border-left: var(--rule-w) solid var(--rule);
}
.nav-item {
  min-height: var(--tap);
  padding: 0 var(--s-3);
  border: 0;
  background: transparent;
  font-size: var(--fs-ui);
  font-weight: var(--fw-medium);
  text-underline-offset: 0.35em;
  text-decoration-thickness: 1px;
  cursor: pointer;
}
.nav-item:hover {
  text-decoration-line: underline;
}

.statusbar {
  background: var(--surface-alt);
  border-bottom: var(--rule-w) solid var(--rule);
}
.statusbar .cell {
  flex-wrap: wrap;
  min-height: 44px;
  padding-block: var(--s-1);
}
.prefs {
  justify-content: flex-end;
  border-left: var(--rule-w) solid var(--rule);
}
.fact {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  min-height: 36px;
  margin-right: var(--s-4);
  padding-right: var(--s-4);
  border-right: var(--rule-w) solid var(--rule);
}
.fact:last-child {
  margin-right: 0;
  padding-right: 0;
  border-right: 0;
}
.fact-label {
  font-size: var(--fs-sm);
  color: var(--ink-3);
  white-space: nowrap;
}
.fact-select,
.fact-btn {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  min-height: 32px;
  padding: 0;
  border: 0;
  border-bottom: var(--rule-w) solid transparent;
  border-radius: 0;
  background-color: transparent;
  color: var(--ink);
  font-size: var(--fs-ui);
  font-weight: var(--fw-medium);
  white-space: nowrap;
  cursor: pointer;
}
.fact-select {
  appearance: none;
  padding-right: 22px;
  background-image: var(--select-caret);
  background-repeat: no-repeat;
  background-position: right 2px center;
}
.fact-select:hover,
.fact-btn:hover {
  border-bottom-color: var(--ink);
}
.fact-select:disabled,
.fact-btn:disabled {
  cursor: default;
  border-bottom-color: transparent;
}
.fact-select:disabled {
  background-image: none;
  padding-right: 0;
}
.fact-action {
  color: var(--ink-3);
  font-weight: var(--fw-regular);
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: var(--radius-mark);
  background: var(--ink);
}
.dot.warn {
  background: var(--signal);
}
.seg > button {
  min-height: 28px;
  padding: 0 var(--s-2);
}
@media (pointer: coarse) {
  .seg > button {
    min-height: 36px;
  }
}

@media (max-width: 980px) {
  .masthead {
    grid-template-columns: auto minmax(0, 1fr);
  }
  .nav {
    justify-content: flex-end;
    padding-left: 0;
    padding-right: calc(var(--gutter) - var(--s-3));
    border-left: 0;
  }
  .statusbar {
    grid-template-columns: minmax(0, 1fr);
  }
  .prefs {
    justify-content: flex-start;
    border-left: 0;
    border-top: var(--rule-w) solid var(--rule);
  }
}
@media (max-width: 560px) {
  /* Schmal reicht ein Pfeil zurück zum Study Hub */
  .hub {
    justify-content: center;
    min-width: var(--tap);
    margin-left: calc(-1 * var(--s-3));
  }
  .hub-text,
  .hub-sep {
    display: none;
  }
  .hub-arrow {
    display: block;
  }
  .nav-item {
    padding: 0 var(--s-2);
  }
  .fact {
    margin-right: var(--s-3);
    padding-right: var(--s-3);
  }
  /* Werte sprechen für sich; Bezeichnungen bleiben für Screenreader */
  .facts .fact-label {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}
</style>
