<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from "vue";

const props = withDefaults(
  defineProps<{ open: boolean; title: string; subtitle?: string; side?: boolean; width?: string }>(),
  { side: false, width: "560px", subtitle: "" },
);
const emit = defineEmits<{ close: [] }>();
const el = ref<HTMLDialogElement | null>(null);

// Natives <dialog>: Fokusfalle, Esc und Inertheit des Hintergrunds gibt es gratis.
watch(
  () => props.open,
  async (open) => {
    await nextTick();
    const d = el.value;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  },
  { immediate: true },
);

function onCancel(e: Event) {
  e.preventDefault();
  emit("close");
}

function onBackdrop(e: MouseEvent) {
  if (e.target === el.value) emit("close");
}

onBeforeUnmount(() => {
  if (el.value?.open) el.value.close();
});
</script>

<template>
  <dialog
    ref="el"
    class="dialog"
    :class="{ side: props.side }"
    :style="{ '--dialog-w': props.width }"
    :aria-label="props.title"
    @cancel="onCancel"
    @click="onBackdrop"
  >
    <div v-if="props.open" class="inner">
      <header class="head">
        <slot name="header">
          <div class="titles">
            <h2 class="title">{{ props.title }}</h2>
            <p v-if="props.subtitle" class="sub">{{ props.subtitle }}</p>
          </div>
        </slot>
        <button class="close" type="button" aria-label="Schliessen" @click="emit('close')">
          <span class="glyph" aria-hidden="true">×</span>
        </button>
      </header>
      <div class="body">
        <slot />
      </div>
      <footer v-if="$slots.footer" class="foot">
        <slot name="footer" />
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
/* Ecken und Schatten kommen aus dem Design (--radius-dialog, --shadow-overlay).
   Das Papierkorn trägt der Dialog selbst, weil er über der Korn-Ebene der Seite liegt. */
.dialog {
  width: min(var(--dialog-w), calc(100vw - 24px));
  max-height: min(88dvh, 900px);
  padding: 0;
  border: var(--rule-w) solid var(--rule-strong);
  border-radius: var(--radius-dialog);
  box-shadow: var(--shadow-overlay);
  background-color: var(--surface);
  background-image: var(--grain);
  color: var(--ink);
  overflow: hidden;
}
.dialog[open] {
  animation: appear var(--t-med) var(--ease);
}
.dialog::backdrop {
  background-color: var(--scrim);
  background-image: var(--grain);
}
.inner {
  display: flex;
  flex-direction: column;
  max-height: inherit;
}
.head {
  display: flex;
  align-items: flex-start;
  gap: var(--s-3);
  padding: var(--s-4) var(--s-2) var(--s-4) var(--s-5);
  border-bottom: var(--rule-w) solid var(--rule);
}
.titles {
  flex: 1;
  min-width: 0;
  padding-top: var(--s-1);
}
.title {
  font-size: var(--fs-h2);
  font-weight: var(--fw-head);
}
.sub {
  margin-top: var(--s-1);
  color: var(--ink-3);
  font-size: var(--fs-sm);
}
.close {
  flex: none;
  display: grid;
  place-items: center;
  width: var(--tap);
  height: var(--tap);
  margin-left: auto;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--ink);
  cursor: pointer;
}
.close:hover {
  background: var(--tint);
}
.close .glyph {
  font-size: 1.75rem;
  font-weight: 300;
}
.body {
  padding: var(--s-5);
  overflow: auto;
  overscroll-behavior: contain;
}
.foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--s-2);
  padding: var(--s-3) var(--s-5) var(--s-4);
  border-top: var(--rule-w) solid var(--rule);
}

/* Seitliches Panel (Desktop) / Blatt von unten (Handy) */
.dialog.side {
  margin: 0 0 0 auto;
  width: min(var(--dialog-w), 100vw);
  height: 100dvh;
  max-height: 100dvh;
  border-width: 0 0 0 var(--rule-w);
  border-radius: var(--radius-dialog) 0 0 var(--radius-dialog);
}
.dialog.side[open] {
  animation: slide-in var(--t-med) var(--ease);
}
.dialog.side .inner {
  height: 100%;
}
@media (max-width: 720px) {
  .dialog,
  .dialog.side {
    margin: auto 0 0 0;
    width: 100vw;
    max-width: 100vw;
    height: auto;
    max-height: 92dvh;
    border-width: var(--rule-w) 0 0 0;
    border-radius: var(--radius-dialog) var(--radius-dialog) 0 0;
    padding-bottom: env(safe-area-inset-bottom);
  }
  .dialog[open],
  .dialog.side[open] {
    animation: sheet-in var(--t-med) var(--ease);
  }
  .head {
    padding-left: var(--gutter);
  }
  .body {
    padding: var(--s-4) var(--gutter);
  }
  .foot {
    padding-inline: var(--gutter);
  }
}
@keyframes appear {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
@keyframes slide-in {
  from {
    opacity: 0;
    transform: translateX(24px);
  }
}
@keyframes sheet-in {
  from {
    opacity: 0;
    transform: translateY(32px);
  }
}
</style>
