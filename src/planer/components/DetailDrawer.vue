<script setup lang="ts">
import { computed } from "vue";
import { app, dataset, entries, plannedKeys, readOnly, swapClass, toggleOffering } from "../state/app";
import { prefs, toggleCompleted } from "../state/prefs";
import { conflictsFor } from "../domain/schedule";
import { DAYS_LONG, DAYS_SHORT, fmtRange } from "../domain/time";
import type { Offering } from "../domain/types";
import BaseDialog from "./BaseDialog.vue";
import Arrow from "./Arrow.vue";

const o = computed(() => (app.ui.selectedKey ? (dataset.value?.byKey.get(app.ui.selectedKey) ?? null) : null));
const planned = computed(() => (o.value ? plannedKeys.value.has(o.value.key) : false));
const siblings = computed(() =>
  o.value ? (dataset.value?.byModule.get(o.value.module.short) ?? []).filter((x) => x.key !== o.value!.key) : [],
);
const plannedSibling = computed(() => siblings.value.find((s) => plannedKeys.value.has(s.key)) ?? null);
const completed = computed(() => (o.value ? prefs.completed.includes(o.value.module.short) : false));

function clashesOf(x: Offering) {
  const ignore = new Set([...plannedKeys.value].filter((k) => k.startsWith(`${x.module.short}|`)));
  return conflictsFor(x, entries.value, ignore);
}
const clash = computed(() => (o.value ? clashesOf(o.value) : []));

const typeLabel: Record<string, string> = {
  onsite: "Vor Ort",
  online: "Online",
  hybrid: "Hybrid",
  external: "Extern",
  flipped: "Flipped Classroom",
};

/** Angaben als Liste «Bezeichnung → Wert» */
const facts = computed(() => {
  const x = o.value;
  if (!x) return [];
  const list: Array<[string, string]> = [
    ["ECTS", x.module.ects ? String(x.module.ects) : "unbekannt"],
    ["Prüfung", x.module.msp ? "Mit Modulschlussprüfung" : "Ohne Modulschlussprüfung"],
    ["Form", typeLabel[x.type] ?? x.type],
  ];
  if (x.flags.english) list.push(["Sprache", "Englisch"]);
  if (x.flags.partTime) list.push(["Studienform", "Berufsbegleitend"]);
  if (x.flags.context) list.push(["Art", "Kontextmodul"]);
  if (x.isBlock || x.hasBlockPart) list.push(["Blockwoche", x.isBlock ? "Ja" : "Zusätzlich zu den Wochenterminen"]);
  return list;
});

const moduleUrl = computed(() =>
  o.value?.module.internalId ? `https://www.fhnw.ch/de/studium/module/${encodeURIComponent(o.value.module.internalId)}` : null,
);

function weekly(x: Offering): string {
  return x.weekly.map((w) => `${DAYS_SHORT[w.weekday]} ${fmtRange(w.start, w.end)}`).join(", ") || "Blockwoche";
}

function close() {
  app.ui.selectedKey = null;
}

function primary() {
  if (!o.value) return;
  if (plannedSibling.value && !planned.value) swapClass(plannedSibling.value.key, o.value.key);
  else toggleOffering(o.value.key);
}

function swapTo(s: Offering) {
  if (!o.value) return;
  swapClass(o.value.key, s.key);
  app.ui.selectedKey = s.key;
}
</script>

<template>
  <BaseDialog :open="!!o" side width="480px" :title="o ? `${o.module.short} · ${o.module.name}` : ''" @close="close">
    <template #header>
      <div v-if="o" class="hero">
        <p class="hero-code">
          <span class="h-short">{{ o.module.short }}</span>
          <span class="h-class">Klasse {{ o.className }}</span>
          <span v-if="planned" class="tag ink">im Plan</span>
        </p>
        <h2 class="h-name">{{ o.module.name }}</h2>
      </div>
    </template>

    <div v-if="o" class="content">
      <div v-if="!readOnly" class="primary-actions">
        <button type="button" class="btn block" :class="planned ? 'danger' : 'primary'" @click="primary">
          <span v-if="!plannedSibling || planned" class="glyph" aria-hidden="true">{{ planned ? "−" : "+" }}</span>
          {{ planned ? "Aus Plan entfernen" : plannedSibling ? `Statt ${plannedSibling.className} nehmen` : "Zum Plan hinzufügen" }}
        </button>
      </div>

      <div v-if="clash.length" class="callout" role="status">
        <p class="callout-title">
          <span class="sq" aria-hidden="true" />
          {{ planned ? "Überschneidung in deinem Plan" : "Überschneidet sich mit deinem Plan" }}
        </p>
        <ul>
          <li v-for="c in clash" :key="c.id" class="tabular">
            {{ c.offering ? `${c.offering.module.short} (${c.offering.className})` : c.event?.name }} ·
            {{ DAYS_SHORT[c.weekday] }} {{ fmtRange(c.start, c.end) }}
          </li>
        </ul>
      </div>

      <section class="sec" aria-labelledby="dd-sessions">
        <h3 id="dd-sessions" class="kicker"><span class="num">01</span>Termine</h3>
        <ul class="sessions">
          <li v-for="(s, i) in o.sessions" :key="i" class="session">
            <span v-if="s.block" class="when"><b>Blockwoche</b></span>
            <span v-else class="when tabular"><b>{{ DAYS_LONG[s.weekday] }}</b><br />{{ fmtRange(s.start, s.end) }}</span>
            <dl class="where">
              <template v-if="s.block">
                <dt class="sr-only">Hinweis</dt>
                <dd class="meta">Daten im offiziellen Plan</dd>
              </template>
              <template v-if="s.rooms.length">
                <dt>Raum</dt>
                <dd>{{ s.rooms.join(", ") }}</dd>
              </template>
              <template v-if="s.lecturers.length">
                <dt>{{ s.lecturers.length === 1 ? "Dozent:in" : "Dozierende" }}</dt>
                <dd>
                  <template v-for="(l, j) in s.lecturers" :key="l.short">
                    {{ l.name }}<span class="muted"> ({{ l.short }})</span><template v-if="j < s.lecturers.length - 1">, </template>
                  </template>
                </dd>
              </template>
            </dl>
          </li>
        </ul>
      </section>

      <section class="sec" aria-labelledby="dd-facts">
        <h3 id="dd-facts" class="kicker"><span class="num">02</span>Angaben</h3>
        <dl class="facts">
          <div v-for="[k, v] in facts" :key="k" class="fact">
            <dt>{{ k }}</dt>
            <dd>{{ v }}</dd>
          </div>
        </dl>
      </section>

      <section v-if="siblings.length" class="sec" aria-labelledby="dd-siblings">
        <h3 id="dd-siblings" class="kicker"><span class="num">03</span>Andere Klassen</h3>
        <ul class="siblings">
          <li v-for="s in siblings" :key="s.key" class="sibling">
            <button type="button" class="sib-main" @click="app.ui.selectedKey = s.key">
              <span class="sib-class">{{ s.className }}</span>
              <span class="sib-time tabular">{{ weekly(s) }}</span>
              <span v-if="plannedKeys.has(s.key)" class="tag ink">im Plan</span>
              <span v-else-if="clashesOf(s).length" class="tag signal">Konflikt</span>
              <span v-else class="sib-ok">passt</span>
            </button>
            <button
              v-if="!readOnly && planned && !plannedKeys.has(s.key)"
              type="button"
              class="btn sm"
              :aria-label="`Zu Klasse ${s.className} wechseln`"
              @click="swapTo(s)"
            >
              Wechseln
            </button>
          </li>
        </ul>
      </section>

      <section class="sec" aria-labelledby="dd-more">
        <h3 id="dd-more" class="kicker"><span class="num">{{ siblings.length ? "04" : "03" }}</span>Weiteres</h3>
        <label class="check">
          <input type="checkbox" :checked="completed" @change="toggleCompleted(o.module.short)" />
          <span>
            <b>Bereits absolviert</b>
            <small>Wird in der Modulsuche ausgeblendet</small>
          </span>
        </label>
        <a v-if="moduleUrl" class="ext" :href="moduleUrl" target="_blank" rel="noopener noreferrer">
          Modulbeschreibung auf fhnw.ch <Arrow dir="out" />
        </a>
      </section>
    </div>
  </BaseDialog>
</template>

<style scoped>
.hero {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: var(--s-2);
  padding-top: var(--s-1);
}
.hero-code {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2) var(--s-3);
  font-size: var(--fs-sm);
}
.h-short {
  font-weight: var(--fw-strong);
}
.h-class {
  color: var(--ink-3);
}
.h-name {
  font-size: var(--fs-h1);
  font-weight: var(--fw-head);
  line-height: 1.05;
  letter-spacing: var(--track-display);
  overflow-wrap: anywhere;
}
.content {
  display: grid;
  gap: var(--s-6);
}
.primary-actions .btn {
  min-height: 48px;
  font-size: var(--fs-body);
}

.callout {
  display: grid;
  gap: var(--s-1);
  padding: var(--s-3) var(--s-4);
  background: var(--signal-tint);
  border-top: 2px solid var(--signal);
  font-size: var(--fs-ui);
}
.callout-title {
  display: flex;
  align-items: baseline;
  gap: var(--s-2);
  font-weight: var(--fw-strong);
}
.sq {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-mark);
  background: var(--signal);
}
.callout ul {
  padding-left: calc(8px + var(--s-2));
}

/* Abschnitte: Nummer und Titel über einer Linie in Schriftfarbe */
.sec {
  display: grid;
  gap: var(--s-2);
}
.sec > .kicker {
  padding-top: var(--s-2);
  border-top: var(--rule-w) solid var(--rule-strong);
}

.session {
  display: grid;
  grid-template-columns: 7.5rem minmax(0, 1fr);
  column-gap: var(--s-4);
  padding-block: var(--s-3);
  border-bottom: var(--rule-w) solid var(--rule);
  font-size: var(--fs-ui);
}
.session:first-child {
  padding-top: var(--s-1);
}
.when b {
  font-weight: var(--fw-strong);
}
.where {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  column-gap: var(--s-3);
  row-gap: 2px;
}
.where dt {
  color: var(--ink-3);
}
.where dd.meta {
  grid-column: 1 / -1;
}
.muted {
  color: var(--ink-3);
}

.fact {
  display: grid;
  grid-template-columns: 7.5rem minmax(0, 1fr);
  column-gap: var(--s-4);
  padding-block: var(--s-2);
  border-bottom: var(--rule-w) solid var(--rule);
  font-size: var(--fs-ui);
}
.fact dt {
  color: var(--ink-3);
}

.sibling {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  border-bottom: var(--rule-w) solid var(--rule);
}
.sib-main {
  flex: 1;
  display: grid;
  grid-template-columns: 4rem minmax(0, 1fr) auto;
  align-items: center;
  column-gap: var(--s-3);
  min-width: 0;
  min-height: var(--tap);
  padding: var(--s-2) 0;
  border: 0;
  background: transparent;
  font-size: var(--fs-ui);
  text-align: left;
  cursor: pointer;
}
.sib-main:hover .sib-time {
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.22em;
}
.sib-class {
  font-weight: var(--fw-strong);
}
.sib-time {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sib-ok {
  color: var(--ink-3);
  font-size: var(--fs-sm);
}

.check {
  display: flex;
  gap: var(--s-3);
  align-items: flex-start;
  padding-block: var(--s-2);
  cursor: pointer;
}
.check input {
  width: 20px;
  height: 20px;
  margin: 1px 0 0;
  accent-color: var(--fill);
}
.check span {
  display: grid;
}
.check small {
  color: var(--ink-3);
  font-size: var(--fs-sm);
}
.ext {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
  justify-self: start;
  min-height: var(--tap);
  font-weight: var(--fw-medium);
}
</style>
