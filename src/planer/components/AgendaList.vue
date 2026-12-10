<script setup lang="ts">
import { computed } from "vue";
import { app, conflictIds, entries, openEventDraft } from "../state/app";
import { DAYS_LONG, fmtRange } from "../domain/time";
import type { Entry } from "../domain/schedule";
import Arrow from "./Arrow.vue";

const groups = computed(() => {
  const byDay = new Map<number, Entry[]>();
  for (const e of [...entries.value].sort((a, b) => a.weekday - b.weekday || a.start - b.start)) {
    const list = byDay.get(e.weekday);
    if (list) list.push(e);
    else byDay.set(e.weekday, [e]);
  }
  return [...byDay.entries()].map(([day, items]) => ({ day, items }));
});

function open(e: Entry) {
  if (e.event) openEventDraft(e.event);
  else if (e.offering) app.ui.selectedKey = e.offering.key;
}
</script>

<template>
  <div class="agenda">
    <section v-for="g in groups" :key="g.day" class="day" :aria-labelledby="`agenda-day-${g.day}`">
      <h3 :id="`agenda-day-${g.day}`" class="day-title">{{ DAYS_LONG[g.day] }}</h3>
      <ul class="rows">
        <li v-for="e in g.items" :key="e.id">
          <button type="button" class="row" :class="{ conflict: conflictIds.has(e.id) }" @click="open(e)">
            <span class="time tabular">{{ fmtRange(e.start, e.end) }}</span>
            <span class="what">
              <template v-if="e.offering">
                <span class="title"><b>{{ e.offering.module.short }}</b> {{ e.offering.module.name }}</span>
                <span class="meta">
                  Klasse {{ e.offering.className }}
                  <template v-if="e.session?.rooms.length"> · {{ e.session.rooms.join(", ") }}</template>
                  <template v-if="e.session?.lecturers.length"> · {{ e.session.lecturers.map((l) => l.name).join(", ") }}</template>
                </span>
              </template>
              <template v-else-if="e.event">
                <span class="title"><b>{{ e.event.name }}</b></span>
                <span class="meta">Eigener Termin</span>
              </template>
            </span>
            <span v-if="e.offering?.module.msp || conflictIds.has(e.id)" class="tags">
              <span v-if="e.offering?.module.msp" class="tag" title="Modulschlussprüfung">MSP</span>
              <span v-if="conflictIds.has(e.id)" class="tag signal">Konflikt</span>
            </span>
            <Arrow class="go" />
          </button>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.agenda {
  display: grid;
  gap: var(--s-6);
}
/* Wochentag links, Termine rechts */
.day {
  display: grid;
  grid-template-columns: var(--meta-w) minmax(0, 1fr);
  column-gap: var(--s-5);
  border-top: var(--rule-w) solid var(--rule-strong);
}
.day-title {
  padding-top: var(--s-3);
  font-size: var(--fs-h3);
  font-weight: var(--fw-head);
}
.row {
  display: grid;
  grid-template-columns: 7.5rem minmax(0, 1fr) auto auto;
  align-items: center;
  column-gap: var(--s-4);
  width: 100%;
  min-height: 60px;
  padding: var(--s-3) 0;
  border: 0;
  border-bottom: var(--rule-w) solid var(--rule);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.row:hover {
  background: var(--tint);
}
.row:hover .title {
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.22em;
}
.time {
  align-self: start;
  padding-top: 1px;
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
}
.row.conflict .time {
  color: var(--signal-text);
}
.what {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.title b {
  font-weight: var(--fw-strong);
}
.meta {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tags {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--s-1);
}
.go {
  margin-right: var(--s-2);
  color: var(--ink-3);
}
@media (max-width: 720px) {
  .day {
    grid-template-columns: minmax(0, 1fr);
  }
  .day-title {
    padding-bottom: var(--s-1);
  }
  .row {
    grid-template-columns: 5.5rem minmax(0, 1fr) auto;
    column-gap: var(--s-3);
  }
  .time {
    font-size: var(--fs-xs);
  }
  .go {
    display: none;
  }
}
</style>
