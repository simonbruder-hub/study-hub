<script setup lang="ts">
import { app, conflicts, stats } from "../state/app";
</script>

<template>
  <nav class="tabs no-print" aria-label="Bereiche">
    <button
      type="button"
      class="tab"
      :aria-current="app.ui.mobileTab === 'plan' ? 'page' : undefined"
      @click="app.ui.mobileTab = 'plan'"
    >
      <span class="num">01</span>
      <span class="label">Stundenplan</span>
      <span v-if="conflicts.length" class="flag" role="img" aria-label="Konflikte vorhanden" />
    </button>
    <button
      type="button"
      class="tab"
      :aria-current="app.ui.mobileTab === 'modules' ? 'page' : undefined"
      @click="app.ui.mobileTab = 'modules'"
    >
      <span class="num">02</span>
      <span class="label">Module</span>
      <span v-if="stats.modules" class="count tabular">{{ stats.modules }}</span>
    </button>
  </nav>
</template>

<style scoped>
.tabs {
  display: none;
}
@media (max-width: 980px) {
  .tabs {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: var(--z-tabs);
    display: grid;
    grid-template-columns: 1fr 1fr;
    padding-bottom: env(safe-area-inset-bottom);
    background: var(--surface);
    border-top: var(--rule-w) solid var(--rule-strong);
  }
}
/* Aktiver Reiter: Balken in Signalfarbe oben, Schrift kräftiger */
.tab {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--s-2);
  min-height: var(--tabs-h);
  padding: 0 var(--gutter);
  border: 0;
  background: transparent;
  color: var(--ink-3);
  font-size: var(--fs-ui);
  font-weight: var(--fw-medium);
  text-align: left;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.tab + .tab {
  border-left: var(--rule-w) solid var(--rule);
}
.tab::before {
  content: "";
  position: absolute;
  inset: -1px 0 auto;
  height: 3px;
  background: transparent;
}
.tab[aria-current="page"] {
  color: var(--ink);
  font-weight: var(--fw-strong);
}
.tab[aria-current="page"]::before {
  background: var(--accent);
}
.tab .num {
  color: inherit;
}
.flag {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-mark);
  background: var(--signal);
}
.count {
  margin-left: auto;
  color: var(--ink-3);
  font-weight: var(--fw-regular);
}
</style>
