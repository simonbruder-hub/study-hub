<script setup lang="ts">
import { computed } from "vue";
import { app, closeShared, dataset, isLatestRevision, loadNewRevision, readOnly, saveSharedAsOwn, viewRevision } from "../state/app";
import { plural } from "../domain/time";
import Arrow from "./Arrow.vue";

const pending = computed(() => app.pendingChanges);

const pendingText = computed(() => {
  const changes = pending.value?.changes ?? [];
  const removed = changes.filter((c) => c.kind === "removed").length;
  const changed = changes.filter((c) => c.kind === "changed").length;
  const parts: string[] = [];
  if (removed) parts.push(`${plural(removed, "Klasse", "Klassen")} ${removed === 1 ? "entfällt" : "entfallen"}`);
  if (changed) parts.push(`${changed} geändert`);
  return parts.join(", ");
});

function backToLatest() {
  const ds = dataset.value;
  if (ds) void viewRevision(ds.term.revisions[0]);
}
</script>

<template>
  <div class="banners no-print">
    <section v-if="readOnly" class="banner ink" role="status">
      <div class="b-text">
        <p class="b-kicker">Geteilter Plan</p>
        <p><b>«{{ app.shared?.name }}»</b>, nur Ansicht. Speichere ihn, um ihn zu bearbeiten.</p>
      </div>
      <div class="b-actions">
        <button type="button" class="btn invert" @click="saveSharedAsOwn">Als eigenen Plan speichern</button>
        <button type="button" class="btn quiet" @click="closeShared">Schliessen</button>
      </div>
    </section>

    <section v-if="pending" class="banner signal" role="alert">
      <div class="b-text">
        <p class="b-kicker">Neue Version «{{ pending.to }}»</p>
        <p>Gegenüber «{{ pending.from }}» betrifft es deinen Plan: {{ pendingText }}.</p>
      </div>
      <div class="b-actions">
        <button type="button" class="btn invert" @click="app.ui.dialog = 'changes'">Änderungen ansehen <Arrow /></button>
      </div>
    </section>

    <section v-else-if="app.newRevision" class="banner ink" role="status">
      <div class="b-text">
        <p class="b-kicker">Neue Version verfügbar</p>
        <p>«{{ app.newRevision.revision }}». Laden und deinen Plan damit prüfen.</p>
      </div>
      <div class="b-actions">
        <button type="button" class="btn invert" @click="loadNewRevision">Laden</button>
        <button type="button" class="btn quiet" @click="app.newRevision = null">Später</button>
      </div>
    </section>

    <section v-if="!isLatestRevision && !readOnly" class="banner plain" role="status">
      <div class="b-text">
        <p class="b-kicker">Ältere Version</p>
        <p>Du siehst «{{ dataset?.revision.name }}». Die neueste ist «{{ dataset?.term.revisions[0].name }}».</p>
      </div>
      <div class="b-actions">
        <button type="button" class="btn" @click="backToLatest">Zur neuesten Version <Arrow /></button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.banners:empty {
  display: none;
}
/* Gleiches Raster wie die Arbeitsfläche: Text links, Aktionen in der Modulspalte */
.banner {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--modules-w);
  border-bottom: var(--rule-w) solid var(--rule);
  animation: appear var(--t-med) var(--ease);
}
.b-text {
  display: grid;
  gap: 2px;
  padding: var(--s-3) var(--gutter);
  font-size: var(--fs-ui);
}
.b-kicker {
  font-weight: var(--fw-strong);
}
.b-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2);
  padding: var(--s-3) var(--gutter);
  border-left: var(--rule-w) solid var(--b-line, var(--rule));
}

.banner.plain {
  background: var(--surface);
}
.banner.ink,
.banner.signal {
  --tint: color-mix(in srgb, currentColor 14%, transparent);
  --tint-strong: color-mix(in srgb, currentColor 22%, transparent);
  --focus: currentColor;
  /* Knopf-Tokens neu setzen, damit sie die Tönung dieser Fläche verwenden */
  --button-bg: transparent;
  --button-hover: var(--tint);
  --button-active: var(--tint-strong);
  --b-line: color-mix(in srgb, currentColor 30%, transparent);
  border-bottom-color: transparent;
}
.banner.ink {
  background: var(--ink);
  color: var(--on-ink);
}
.banner.signal {
  background: var(--signal);
  color: var(--on-signal);
}
.banner.ink .btn,
.banner.signal .btn {
  --btn-fg: currentColor;
  --btn-line: currentColor;
}
.banner .btn.quiet {
  --btn-line: transparent;
}
.banner.ink .btn.invert {
  --btn-bg: var(--on-ink);
  --btn-fg: var(--ink);
  --btn-line: var(--on-ink);
}
.banner.signal .btn.invert {
  --btn-bg: var(--on-signal);
  --btn-fg: var(--signal-text);
  --btn-line: var(--on-signal);
}
.banner .btn.invert:hover {
  text-decoration: underline;
  text-underline-offset: 0.3em;
}

@keyframes appear {
  from {
    opacity: 0;
  }
}

@media (max-width: 980px) {
  .banner {
    grid-template-columns: minmax(0, 1fr);
  }
  .b-text {
    padding-bottom: var(--s-2);
  }
  .b-actions {
    padding-top: 0;
    border-left: 0;
  }
}
</style>
