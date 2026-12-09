<script setup lang="ts">
import { computed } from "vue";
import { app, checkForUpdates, dataset, viewRevision } from "../state/app";
import { fmtDate, fmtRelative, termLongLabel } from "../domain/time";
import type { Revision } from "../domain/types";
import BaseDialog from "./BaseDialog.vue";

const open = computed(() => app.ui.dialog === "revisions");
const term = computed(() => dataset.value?.term);

function pick(r: Revision) {
  app.ui.dialog = "";
  void viewRevision(r);
}
</script>

<template>
  <BaseDialog
    :open="open"
    title="Versionen"
    :subtitle="term ? `${termLongLabel(term.name)}, neueste zuerst` : ''"
    width="600px"
    @close="app.ui.dialog = ''"
  >
    <p class="intro">
      Der Planer lädt automatisch die neueste Version der Modulplaner-API und prüft deinen Plan dagegen. Ältere Versionen
      dienen zum Vergleich.
    </p>
    <ol class="revs">
      <li v-for="(r, i) in term?.revisions ?? []" :key="r.pk">
        <button
          type="button"
          class="rev"
          :aria-current="dataset?.revision.pk === r.pk ? 'true' : undefined"
          @click="pick(r)"
        >
          <span class="num">{{ String(i + 1).padStart(2, "0") }}</span>
          <span class="r-main">
            <span class="r-top">
              <b>{{ r.name }}</b>
              <span v-if="i === 0" class="tag">neueste</span>
              <span v-if="dataset?.revision.pk === r.pk" class="tag ink">angezeigt</span>
            </span>
            <span v-if="r.changes" class="changes">{{ r.changes }}</span>
          </span>
          <span class="date tabular">{{ fmtDate(r.updatedDate) }}</span>
        </button>
      </li>
    </ol>
    <template #footer>
      <span class="checked">Zuletzt geprüft {{ fmtRelative(app.termsFetchedAt) }}</span>
      <button type="button" class="btn" :disabled="app.refreshing" @click="checkForUpdates(true)">
        {{ app.refreshing ? "Prüft …" : "Jetzt prüfen" }}
      </button>
    </template>
  </BaseDialog>
</template>

<style scoped>
.intro {
  margin-bottom: var(--s-4);
  color: var(--ink-2);
  font-size: var(--fs-ui);
}
.revs {
  border-top: var(--rule-w) solid var(--rule-strong);
}
.rev {
  display: grid;
  grid-template-columns: 2.5rem minmax(0, 1fr) auto;
  align-items: baseline;
  column-gap: var(--s-3);
  width: 100%;
  min-height: 52px;
  padding: var(--s-3) 0;
  border: 0;
  border-bottom: var(--rule-w) solid var(--rule);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.rev:hover {
  background: var(--tint);
}
.rev[aria-current="true"] .num {
  color: var(--accent-text);
}
.r-main {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.r-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2);
}
.r-top b {
  font-weight: var(--fw-strong);
}
.changes {
  overflow-wrap: anywhere;
  color: var(--ink-3);
  font-size: var(--fs-sm);
}
.date {
  padding-right: var(--s-2);
  color: var(--ink-3);
  font-size: var(--fs-sm);
}
.checked {
  align-self: center;
  margin-right: auto;
  color: var(--ink-3);
  font-size: var(--fs-sm);
}
</style>
