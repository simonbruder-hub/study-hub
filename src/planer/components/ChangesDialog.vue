<script setup lang="ts">
import { computed } from "vue";
import { acknowledgeChanges, app, dataset, offeringLabel, removeKey, swapClass } from "../state/app";
import { DAYS_SHORT, fmtRange } from "../domain/time";
import BaseDialog from "./BaseDialog.vue";

const pending = computed(() => app.pendingChanges);
const open = computed(() => app.ui.dialog === "changes" && !!pending.value);

function alt(key: string) {
  return dataset.value?.byKey.get(key);
}

function slots(key: string): string {
  const o = alt(key);
  if (!o) return "";
  return o.weekly.map((s) => `${DAYS_SHORT[s.weekday]} ${fmtRange(s.start, s.end)}`).join(", ") || "Block";
}

function close() {
  app.ui.dialog = "";
}
</script>

<template>
  <BaseDialog
    :open="open"
    title="Änderungen für deinen Plan"
    :subtitle="pending ? `Von «${pending.from}» zu «${pending.to}»` : ''"
    width="620px"
    @close="close"
  >
    <ol v-if="pending" class="changes">
      <li v-for="(c, i) in pending.changes" :key="c.key" class="change">
        <span class="num">{{ String(i + 1).padStart(2, "0") }}</span>
        <div class="c-body">
          <p class="c-head">
            <b>{{ offeringLabel(c.key) }}</b>
            <span class="tag" :class="{ signal: c.kind === 'removed' }">{{ c.kind === "removed" ? "entfällt" : "geändert" }}</span>
          </p>
          <ul class="details">
            <li v-for="d in c.details" :key="d">{{ d }}</li>
          </ul>
          <div v-if="c.kind === 'removed'" class="c-actions">
            <template v-if="c.alternatives.length">
              <span class="meta">Wechseln zu</span>
              <template v-for="k in c.alternatives.slice(0, 4)" :key="k">
                <button
                  v-if="alt(k)"
                  type="button"
                  class="btn sm"
                  :aria-label="`Zu Klasse ${alt(k)!.className} wechseln, ${slots(k)}`"
                  @click="swapClass(c.key, k)"
                >
                  {{ alt(k)!.className }} · {{ slots(k) }}
                </button>
              </template>
            </template>
            <span v-else class="meta">Keine andere Klasse in dieser Version.</span>
            <button type="button" class="btn sm quiet" @click="removeKey(c.key)">Aus Plan entfernen</button>
          </div>
        </div>
      </li>
    </ol>
    <template #footer>
      <button type="button" class="btn quiet" @click="close">Später</button>
      <button type="button" class="btn primary" @click="acknowledgeChanges">Verstanden</button>
    </template>
  </BaseDialog>
</template>

<style scoped>
.changes {
  border-top: var(--rule-w) solid var(--rule-strong);
}
.change {
  display: grid;
  grid-template-columns: 2.5rem minmax(0, 1fr);
  column-gap: var(--s-3);
  padding-block: var(--s-3);
  border-bottom: var(--rule-w) solid var(--rule);
}
.c-body {
  display: grid;
  gap: var(--s-2);
  min-width: 0;
}
.c-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2);
}
.c-head b {
  font-weight: var(--fw-strong);
}
.details {
  color: var(--ink-2);
  font-size: var(--fs-ui);
}
.c-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2);
}
</style>
