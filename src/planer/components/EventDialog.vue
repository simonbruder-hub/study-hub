<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { app, entries } from "../state/app";
import { activePlan, removeEvent, upsertEvent } from "../state/plans";
import { uid } from "../state/storage";
import { toast } from "../state/toasts";
import { overlaps } from "../domain/schedule";
import { DAYS_LONG, DAYS_SHORT, fmtRange, fmtTime, parseTime } from "../domain/time";
import BaseDialog from "./BaseDialog.vue";

const name = ref("");
const weekday = ref(0);
const from = ref("08:00");
const to = ref("09:00");
const touched = ref(false);

watch(
  () => app.ui.eventDraft,
  (d) => {
    if (!d) return;
    name.value = d.event.name;
    weekday.value = d.event.weekday;
    from.value = fmtTime(d.event.start);
    to.value = fmtTime(d.event.end);
    touched.value = false;
  },
  { immediate: true },
);

const start = computed(() => parseTime(from.value));
const end = computed(() => parseTime(to.value));
const errors = computed(() => {
  const e: Record<string, string> = {};
  if (!name.value.trim()) e.name = "Name fehlt, z. B. «Arbeit» oder «Training».";
  if (start.value == null) e.from = "Ungültige Zeit.";
  if (end.value == null) e.to = "Ungültige Zeit.";
  if (start.value != null && end.value != null && end.value <= start.value) e.to = "Das Ende muss nach dem Beginn liegen.";
  return e;
});
const valid = computed(() => Object.keys(errors.value).length === 0);

const clashes = computed(() => {
  if (start.value == null || end.value == null) return [];
  const id = app.ui.eventDraft?.event.id;
  const me = { weekday: weekday.value, start: start.value, end: end.value };
  return entries.value.filter((e) => e.owner !== `ev:${id}` && overlaps(me, e));
});

function close() {
  app.ui.eventDraft = null;
}

function save() {
  touched.value = true;
  const plan = activePlan();
  const draft = app.ui.eventDraft;
  if (!valid.value || !plan || !draft) return;
  upsertEvent(plan, {
    id: draft.event.id || uid(),
    name: name.value.trim().slice(0, 80),
    weekday: weekday.value,
    start: start.value!,
    end: end.value!,
  });
  close();
}

function remove() {
  const plan = activePlan();
  const draft = app.ui.eventDraft;
  if (!plan || !draft) return;
  const undo = removeEvent(plan, draft.event.id);
  close();
  toast(`Termin «${draft.event.name}» gelöscht.`, { action: undo ? { label: "Rückgängig", run: undo } : undefined });
}
</script>

<template>
  <BaseDialog
    :open="!!app.ui.eventDraft"
    :title="app.ui.eventDraft?.isNew ? 'Eigener Termin' : 'Termin bearbeiten'"
    subtitle="Arbeit, Training, Pendeln. Wird bei Konflikten mitgeprüft."
    width="480px"
    @close="close"
  >
    <form id="event-form" class="form" novalidate @submit.prevent="save">
      <label class="field">
        <span class="field-label">Name</span>
        <input
          v-model="name"
          class="input"
          maxlength="80"
          placeholder="z. B. Arbeit"
          autofocus
          :aria-invalid="touched && !!errors.name"
          aria-describedby="ev-name-err"
        />
        <small v-if="touched && errors.name" id="ev-name-err" class="err">{{ errors.name }}</small>
      </label>

      <div class="field">
        <span id="ev-day-label" class="field-label">Wochentag</span>
        <div class="days" role="radiogroup" aria-labelledby="ev-day-label">
          <button
            v-for="d in [0, 1, 2, 3, 4, 5]"
            :key="d"
            type="button"
            role="radio"
            class="day"
            :aria-checked="weekday === d"
            :aria-label="DAYS_LONG[d]"
            @click="weekday = d"
          >
            {{ DAYS_SHORT[d] }}
          </button>
        </div>
      </div>

      <div class="times">
        <label class="field">
          <span class="field-label">Von</span>
          <input v-model="from" class="input tabular" type="time" step="900" :aria-invalid="!!errors.from" />
        </label>
        <label class="field">
          <span class="field-label">Bis</span>
          <input v-model="to" class="input tabular" type="time" step="900" :aria-invalid="!!errors.to" />
        </label>
      </div>
      <small v-if="errors.to" class="err">{{ errors.to }}</small>

      <p v-if="clashes.length" class="warn">
        <span class="sq" aria-hidden="true" />
        <span>
          Überschneidet sich mit
          {{ clashes.map((c) => (c.offering ? c.offering.module.short : c.event?.name)).join(", ") }}
          ({{ DAYS_SHORT[weekday] }} {{ start != null && end != null ? fmtRange(start, end) : "" }}).
        </span>
      </p>
    </form>

    <template #footer>
      <button v-if="!app.ui.eventDraft?.isNew" type="button" class="btn danger delete" @click="remove">Löschen</button>
      <button type="button" class="btn quiet" @click="close">Abbrechen</button>
      <button type="submit" form="event-form" class="btn primary" :disabled="touched && !valid">Speichern</button>
    </template>
  </BaseDialog>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--s-5);
}
/* Wochentage als zusammenhängende Leiste mit 1-px-Linien */
.days {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  border: var(--rule-w) solid var(--ink);
  border-radius: var(--radius-group);
  overflow: clip;
}
.day {
  min-height: var(--control-h);
  border: 0;
  background: transparent;
  color: var(--ink);
  font-size: var(--fs-ui);
  font-weight: var(--fw-medium);
  cursor: pointer;
}
.day + .day {
  border-left: var(--rule-w) solid var(--ink);
}
.day:hover {
  background: var(--tint);
}
.day[aria-checked="true"] {
  background: var(--fill);
  color: var(--on-fill);
}
.times {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--s-3);
}
.err {
  margin-top: calc(-1 * var(--s-3));
  color: var(--signal-text);
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
}
.field .err {
  margin-top: 0;
}
.warn {
  display: flex;
  gap: var(--s-2);
  align-items: baseline;
  padding: var(--s-3) var(--s-4);
  background: var(--signal-tint);
  border-top: 2px solid var(--signal);
  font-size: var(--fs-ui);
}
.sq {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-mark);
  background: var(--signal);
}
.delete {
  margin-right: auto;
}
</style>
