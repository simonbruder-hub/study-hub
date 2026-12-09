<script setup lang="ts">
import { dismiss, toasts, type Toast } from "../state/toasts";

function run(t: Toast) {
  t.action?.run();
  dismiss(t.id);
}
</script>

<template>
  <div class="host no-print" aria-live="polite" aria-atomic="false">
    <TransitionGroup name="toast">
      <div v-for="t in toasts" :key="t.id" class="toast" :class="t.kind" role="status">
        <span v-if="t.kind !== 'info'" class="mark" aria-hidden="true" />
        <span class="msg">{{ t.message }}</span>
        <button v-if="t.action" type="button" class="action" @click="run(t)">{{ t.action.label }}</button>
        <button type="button" class="x" aria-label="Meldung schliessen" @click="dismiss(t.id)">
          <span class="glyph" aria-hidden="true">×</span>
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
/* Meldungen: flacher Balken in Schriftfarbe, unten links an der Rasterkante */
.host {
  position: fixed;
  left: var(--gutter);
  bottom: calc(var(--s-5) + env(safe-area-inset-bottom));
  z-index: var(--z-toast);
  display: grid;
  width: min(480px, calc(100vw - 2 * var(--gutter)));
  pointer-events: none;
}
/* Mehrere Meldungen bilden einen Block, getrennt durch eine Haarlinie */
.toast + .toast {
  border-top: var(--rule-w) solid color-mix(in srgb, var(--on-ink) 24%, var(--ink));
}
.toast {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: var(--s-3);
  min-height: 52px;
  padding: var(--s-1) var(--s-1) var(--s-1) var(--s-4);
  border-radius: var(--radius-group);
  box-shadow: var(--shadow-overlay);
  background: var(--ink);
  color: var(--on-ink);
  font-size: var(--fs-ui);
}
.mark {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-mark);
  background: var(--on-ink);
}
.toast.error .mark {
  background: var(--signal);
}
.msg {
  flex: 1;
  min-width: 0;
}
.action {
  min-height: var(--tap);
  padding: 0 var(--s-3);
  border: 0;
  background: transparent;
  color: inherit;
  font-weight: var(--fw-strong);
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.25em;
  cursor: pointer;
}
.action:hover,
.x:hover {
  background: color-mix(in srgb, currentColor 14%, transparent);
}
.action:focus-visible,
.x:focus-visible {
  outline-color: currentColor;
  outline-offset: -2px;
}
.x {
  display: grid;
  place-items: center;
  width: var(--tap);
  height: var(--tap);
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}
.x .glyph {
  font-size: 1.5rem;
  font-weight: 300;
}
.toast-enter-active,
.toast-leave-active {
  transition:
    opacity var(--t-med) var(--ease),
    transform var(--t-med) var(--ease);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
@media (max-width: 980px) {
  .host {
    bottom: calc(var(--tabs-h) + var(--s-3) + env(safe-area-inset-bottom));
  }
}
</style>
