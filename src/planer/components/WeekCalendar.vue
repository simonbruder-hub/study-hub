<script setup lang="ts">
import { computed } from "vue";
import { app, conflictIds, dataset, entries, openEventDraft, plannedKeys, readOnly } from "../state/app";
import { layoutDay, offeringEntries, type Entry } from "../domain/schedule";
import { DAYS_LONG, DAYS_SHORT, fmtRange, fmtTime } from "../domain/time";
import { hueFor } from "../domain/color";

const HOUR_H = 56;

interface CalItem extends Entry {
  preview?: boolean;
}

const previewItems = computed<CalItem[]>(() => {
  const key = app.ui.previewKey;
  const o = key ? dataset.value?.byKey.get(key) : undefined;
  if (!o || plannedKeys.value.has(o.key)) return [];
  return offeringEntries(o).map((e) => ({ ...e, id: `preview:${e.id}`, preview: true }));
});

const allItems = computed<CalItem[]>(() => [...entries.value, ...previewItems.value]);

const days = computed(() => {
  const base = [0, 1, 2, 3, 4];
  return allItems.value.some((e) => e.weekday === 5) ? [...base, 5] : base;
});

const range = computed(() => {
  let start = 8;
  let end = 18;
  for (const e of allItems.value) {
    start = Math.min(start, Math.floor(e.start / 3600));
    end = Math.max(end, Math.ceil(e.end / 3600));
  }
  return { start, end };
});

const hours = computed(() => Array.from({ length: range.value.end - range.value.start }, (_, i) => range.value.start + i));

const columns = computed(() =>
  days.value.map((d) => ({
    day: d,
    placed: layoutDay(allItems.value.filter((e) => e.weekday === d)),
  })),
);

// 1 px Abstand zwischen Terminen, damit die Rasterlinien sichtbar bleiben
function style(e: CalItem, col: number, cols: number) {
  const top = ((e.start - range.value.start * 3600) / 3600) * HOUR_H + 1;
  const height = Math.max(22, ((e.end - e.start) / 3600) * HOUR_H - 2);
  const hue = e.offering ? hueFor(e.offering.module.short) : 210;
  return {
    top: `${top}px`,
    height: `${height}px`,
    left: `calc(${(col / cols) * 100}% + 1px)`,
    width: `calc(${100 / cols}% - 2px)`,
    "--hue": String(hue),
  };
}

function label(e: CalItem): string {
  const when = `${DAYS_LONG[e.weekday]} ${fmtRange(e.start, e.end)}`;
  if (e.event) return `Eigener Termin ${e.event.name}, ${when}`;
  const o = e.offering!;
  const rooms = e.session?.rooms.join(", ");
  const conflict = conflictIds.value.has(e.id) ? ", Überschneidung" : "";
  const msp = o.module.msp ? ", mit Modulschlussprüfung" : "";
  return `${o.module.short} ${o.module.name}, Klasse ${o.className}, ${when}${rooms ? `, Raum ${rooms}` : ""}${msp}${conflict}`;
}

function onItem(e: CalItem) {
  if (e.preview) return;
  if (e.event) openEventDraft(e.event);
  else if (e.offering) app.ui.selectedKey = e.offering.key;
}

function onColumnClick(ev: MouseEvent, day: number) {
  if (readOnly.value || ev.target !== ev.currentTarget) return;
  const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
  const y = ev.clientY - rect.top;
  const raw = range.value.start * 3600 + (y / HOUR_H) * 3600;
  const start = Math.floor(raw / 900) * 900;
  openEventDraft({ weekday: day, start, end: Math.min(start + 3600, 23 * 3600 + 45 * 60) });
}

const totalHeight = computed(() => (range.value.end - range.value.start) * HOUR_H);
</script>

<template>
  <div class="cal" :style="{ '--hour-h': `${HOUR_H}px`, '--days': days.length }">
    <div class="head" role="presentation">
      <div class="gutter" />
      <div v-for="d in days" :key="d" class="day-name">
        <span class="long">{{ DAYS_LONG[d] }}</span>
        <span class="short">{{ DAYS_SHORT[d] }}</span>
      </div>
    </div>

    <div class="grid" :style="{ height: `${totalHeight}px` }">
      <div class="lines" aria-hidden="true">
        <div v-for="h in hours" :key="h" class="line" />
      </div>

      <div class="gutter hours" aria-hidden="true">
        <div v-for="h in hours" :key="h" class="hour-label tabular">{{ fmtTime(h * 3600) }}</div>
      </div>

      <div
        v-for="col in columns"
        :key="col.day"
        class="col"
        :class="{ clickable: !readOnly }"
        :title="readOnly ? undefined : 'Klicken für einen eigenen Termin'"
        @click="onColumnClick($event, col.day)"
      >
        <button
          v-for="p in col.placed"
          :key="p.item.id"
          type="button"
          class="ev mod-color"
          :class="{
            preview: p.item.preview,
            personal: !!p.item.event,
            conflict: conflictIds.has(p.item.id),
            selected: p.item.offering && app.ui.selectedKey === p.item.offering.key,
            short: p.item.end - p.item.start < 3600,
          }"
          :style="style(p.item, p.col, p.cols)"
          :aria-label="label(p.item)"
          :tabindex="p.item.preview ? -1 : 0"
          @click.stop="onItem(p.item)"
        >
          <template v-if="p.item.offering">
            <span class="ev-title">
              <span class="ev-short">{{ p.item.offering.module.short }}</span>
              <span class="ev-class">{{ p.item.offering.className }}</span>
              <span v-if="p.item.offering.module.msp" class="ev-msp" title="Modulschlussprüfung">MSP</span>
              <span v-if="conflictIds.has(p.item.id)" class="ev-alert" aria-hidden="true">!</span>
            </span>
            <span class="ev-meta tabular">{{ fmtRange(p.item.start, p.item.end) }}</span>
            <span v-if="p.item.session?.rooms.length" class="ev-meta ev-room">
              {{ p.item.session.rooms.join(", ") }}
            </span>
            <span v-if="p.item.session?.type === 'online'" class="ev-meta">Online</span>
          </template>
          <template v-else-if="p.item.event">
            <span class="ev-title">
              <span class="ev-short">{{ p.item.event.name }}</span>
              <span v-if="conflictIds.has(p.item.id)" class="ev-alert" aria-hidden="true">!</span>
            </span>
            <span class="ev-meta tabular">{{ fmtRange(p.item.start, p.item.end) }}</span>
          </template>
          <span v-if="p.item.preview" class="ev-preview-tag">Vorschau</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cal {
  --gutter-w: var(--cal-gutter);
  position: relative;
  border-bottom: var(--rule-w) solid var(--rule);
}
.head,
.grid {
  display: grid;
  grid-template-columns: var(--gutter-w) repeat(var(--days), minmax(0, 1fr));
}

/* Kopf wie eine Tabellenzeile: Linie in Schriftfarbe oben, feine Linie unten */
.head {
  position: sticky;
  top: var(--sticky-top, 0px);
  z-index: 3;
  background: var(--surface);
  border-top: var(--rule-w) solid var(--rule-strong);
  border-bottom: var(--rule-w) solid var(--rule);
}
.day-name {
  padding: var(--s-2) var(--s-2);
  border-left: var(--rule-w) solid var(--rule);
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
}
.day-name .short {
  display: none;
}

.grid {
  position: relative;
}
/* Stundenlinien als echte Elemente: folgen dem Design, keine Verläufe */
.lines {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.line {
  height: var(--hour-h);
  border-top: var(--rule-w) solid var(--rule);
}
.line:first-child {
  border-top-color: transparent;
}
.hours {
  position: relative;
}
.hour-label {
  height: var(--hour-h);
  padding: 3px var(--s-2) 0 0;
  text-align: right;
  font-size: var(--fs-xs);
  color: var(--ink-3);
}
.col {
  position: relative;
  border-left: var(--rule-w) solid var(--rule);
}
.col.clickable {
  cursor: copy;
}
.col.clickable:hover {
  background: color-mix(in srgb, var(--ink) 3%, transparent);
}

/* Termine: flache Fläche in --ev-bg, Konflikt in Signalfarbe, Ecken aus --radius-event */
.ev {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1px;
  padding: 4px 6px;
  border: 0;
  border-radius: var(--radius-event);
  background-color: var(--mod-bg);
  color: var(--mod-fg);
  text-align: left;
  overflow: hidden;
  container: ev / inline-size;
  cursor: pointer;
  z-index: 1;
  animation: ev-in var(--t-med) var(--ease);
}
.ev:hover {
  z-index: 2;
  outline: var(--rule-w) solid var(--ev-line);
  outline-offset: 1px;
}
.ev.selected {
  z-index: 2;
  outline: 2px solid var(--ev-ring);
  outline-offset: 1px;
}
.ev:focus-visible {
  outline: 2px solid var(--focus);
  outline-offset: 2px;
}
.ev.personal {
  --mod-bg: var(--ev-personal-bg);
  --mod-fg: var(--ev-personal-fg);
  --mod-meta: var(--ink-2);
  border: var(--rule-w) solid var(--ev-line);
  background-image: var(--hatch);
}
.ev.conflict {
  --mod-bg: var(--ev-conflict-bg);
  --mod-fg: var(--ev-conflict-fg);
  --mod-meta: var(--ev-conflict-fg);
  --ev-ring: var(--ev-line);
  border-color: var(--ev-conflict-bg);
  background-image: none;
}
.ev.preview {
  --mod-bg: var(--surface);
  --mod-fg: var(--ink);
  --mod-meta: var(--ink-2);
  border: var(--rule-w) dashed var(--ev-line);
  background-image: var(--hatch);
  cursor: default;
  z-index: 4;
  animation: none;
}
.ev-title {
  display: flex;
  align-items: center;
  gap: 5px;
  width: 100%;
  min-width: 0;
  font-size: var(--fs-sm);
  line-height: 1.2;
}
/* Bei schmalen Spalten zuerst die Klasse kürzen, das Modulkürzel bleibt lesbar */
.ev-short {
  flex: 0 1 auto;
  min-width: 0;
  font-weight: var(--fw-strong);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ev-class {
  flex: 0 1000 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--mod-meta);
  font-size: var(--fs-xs);
  white-space: nowrap;
}
/* Modulschlussprüfung: kleines Zeichen in der Schriftfarbe des Termins, wird nie gekürzt */
.ev-msp {
  flex: none;
  padding: 0 3px;
  border: var(--rule-w) solid currentColor;
  border-radius: var(--radius-mark);
  font-size: 10px;
  font-weight: var(--fw-medium);
  line-height: 13px;
  letter-spacing: 0.02em;
}
/* Konflikt zusätzlich ohne Farbe erkennbar */
.ev-alert {
  flex: none;
  display: grid;
  place-items: center;
  width: 14px;
  height: 14px;
  margin-left: auto;
  border-radius: var(--radius-mark);
  background: var(--mod-fg);
  color: var(--mod-bg);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}
.ev-meta {
  max-width: 100%;
  overflow: hidden;
  color: var(--mod-meta);
  font-size: var(--fs-xs);
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ev.short .ev-meta + .ev-meta {
  display: none;
}
/* In schmalen (parallelen) Terminen Klasse und Raum ausblenden statt anzuschneiden */
@container ev (max-width: 96px) {
  .ev-class,
  .ev-room {
    display: none;
  }
  /* Ohne Platz rückt MSP unter das Kürzel, statt es abzuschneiden */
  .ev-title {
    flex-wrap: wrap;
    row-gap: 2px;
  }
}
/* Sehr schmal (Handy, parallele Termine): nur Kürzel und MSP */
@container ev (max-width: 56px) {
  .ev-alert,
  .ev-meta {
    display: none;
  }
  .ev-short {
    flex-basis: 100%; /* MSP immer auf der zweiten Zeile, bei allen Terminen gleich */
    font-size: 11px;
    text-overflow: clip;
  }
  .ev-msp {
    padding: 0 2px;
    font-size: 9px;
    line-height: 11px;
  }
}
.ev-preview-tag {
  position: absolute;
  right: 6px;
  bottom: 4px;
  padding: 1px 4px;
  /* Mittelpunkt-Regel: sitzt 4 px vor der Ecke des Termins */
  border-radius: max(0px, calc(var(--radius-event) - 4px));
  background: var(--ink);
  color: var(--on-ink);
  font-size: 10px;
  font-weight: var(--fw-medium);
  line-height: 1.3;
}
@keyframes ev-in {
  from {
    opacity: 0;
  }
}

@media (max-width: 720px) {
  .cal {
    --gutter-w: 38px;
  }
  .day-name {
    padding-inline: var(--s-1);
    text-align: center;
  }
  .day-name .long {
    display: none;
  }
  .day-name .short {
    display: inline;
  }
  .hour-label {
    padding-right: 4px;
    font-size: 10.5px;
  }
  .ev {
    padding: 3px 4px;
  }
  .ev-class,
  .ev-room {
    display: none;
  }
  .ev-title {
    font-size: 11.5px;
  }
}

/* Druck: Termine als Rahmen statt schwarzer Flächen */
@media print {
  .cal {
    break-inside: avoid;
  }
  .head {
    position: static;
  }
  .ev {
    animation: none;
    background: #fff !important;
    color: #000 !important;
    border: 1px solid #000 !important;
  }
  .ev.conflict {
    border-width: 2px !important;
  }
  .ev-meta,
  .ev-class {
    color: #333 !important;
  }
  .ev-alert {
    background: #000 !important;
    color: #fff !important;
  }
}
</style>
