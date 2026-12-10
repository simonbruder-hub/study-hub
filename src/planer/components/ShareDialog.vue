<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { app, currentPlan, importShared } from "../state/app";
import { decodePlan, encodePlan, parseLegacyLink } from "../domain/share";
import { plural } from "../domain/time";
import BaseDialog from "./BaseDialog.vue";

const open = computed(() => app.ui.dialog === "share");
const copied = ref(false);
const copyFailed = ref(false);
const linkInput = ref<HTMLInputElement | null>(null);
const pasted = ref("");
const pasteError = ref("");

watch(open, (o) => {
  if (o) {
    copied.value = false;
    copyFailed.value = false;
    pasted.value = "";
    pasteError.value = "";
  }
});

const link = computed(() => {
  const plan = currentPlan.value;
  if (!plan) return "";
  return `${location.origin}${location.pathname}#s=${encodePlan(plan)}`;
});

const canNativeShare = typeof navigator !== "undefined" && "share" in navigator;

async function copy() {
  copyFailed.value = false;
  try {
    await navigator.clipboard.writeText(link.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 2500);
  } catch {
    copyFailed.value = true;
    linkInput.value?.select();
  }
}

async function nativeShare() {
  try {
    await navigator.share({ title: currentPlan.value?.name ?? "Stundenplan", url: link.value });
  } catch {
    /* abgebrochen */
  }
}

function doImport() {
  pasteError.value = "";
  const text = pasted.value.trim();
  const own = /[#&]s=([A-Za-z0-9_-]+)/.exec(text);
  const shared = own ? decodePlan(own[1]) : parseLegacyLink(text);
  if (!shared) {
    pasteError.value = "Das ist kein gültiger Plan-Link.";
    return;
  }
  importShared(shared);
  app.ui.dialog = "";
}
</script>

<template>
  <BaseDialog
    :open="open"
    title="Teilen"
    subtitle="Wer den Link öffnet, sieht deinen Plan und kann ihn übernehmen."
    width="640px"
    @close="app.ui.dialog = ''"
  >
    <div class="options">
      <section class="opt" aria-labelledby="sh-link">
        <h3 id="sh-link" class="opt-head"><span class="num">01</span>Link</h3>
        <div class="opt-body">
          <div class="link-row">
            <label class="sr-only" for="share-link">Link zum Plan</label>
            <input
              id="share-link"
              ref="linkInput"
              class="input"
              readonly
              :value="link"
              @focus="($event.target as HTMLInputElement).select()"
            />
            <button type="button" class="btn primary" @click="copy">{{ copied ? "Kopiert" : "Kopieren" }}</button>
          </div>
          <p v-if="copyFailed" class="error" role="alert">Kopieren nicht erlaubt. Der Link ist markiert: Strg+C drücken.</p>
          <p class="hint">
            Enthält «{{ currentPlan?.name }}» mit {{ plural(currentPlan?.items.length ?? 0, "Klasse", "Klassen")
            }}<template v-if="currentPlan?.extras.length">, {{ plural(currentPlan.extras.length, "Modul ohne Termine", "Modulen ohne Termine") }}</template>
            und
            {{ plural(currentPlan?.events.length ?? 0, "eigenem Termin", "eigenen Terminen") }}. Nichts davon wird auf einem Server
            gespeichert.
          </p>
          <button v-if="canNativeShare" type="button" class="btn" @click="nativeShare">Über eine App teilen …</button>
        </div>
      </section>

      <section class="opt" aria-labelledby="sh-import">
        <h3 id="sh-import" class="opt-head"><span class="num">02</span>Importieren</h3>
        <div class="opt-body">
          <p class="hint">Semesterplaner-Links und Share-Links aus dem offiziellen Modulplaner.</p>
          <textarea
            v-model="pasted"
            class="input paste"
            rows="3"
            placeholder="https://…/#/?state=…"
            :aria-invalid="!!pasteError"
            aria-label="Link einfügen"
          />
          <p v-if="pasteError" class="error" role="alert">{{ pasteError }}</p>
          <button type="button" class="btn" :disabled="!pasted.trim()" @click="doImport">Importieren</button>
        </div>
      </section>
    </div>
  </BaseDialog>
</template>

<style scoped>
.options {
  display: grid;
  gap: var(--s-6);
}
.opt {
  display: grid;
  grid-template-columns: 8.5rem minmax(0, 1fr);
  column-gap: var(--s-5);
  padding-top: var(--s-3);
  border-top: var(--rule-w) solid var(--rule-strong);
}
.opt-head {
  display: flex;
  align-items: baseline;
  gap: var(--s-3);
  font-size: var(--fs-h3);
  font-weight: var(--fw-head);
}
.opt-head .num {
  font-size: var(--fs-sm);
}
.opt-body {
  display: grid;
  justify-items: start;
  gap: var(--s-3);
  min-width: 0;
}
.link-row {
  display: flex;
  gap: var(--s-2);
  justify-self: stretch;
}
.link-row .input {
  flex: 1;
  min-width: 0;
  font-size: var(--fs-sm);
}
.hint {
  color: var(--ink-2);
  font-size: var(--fs-ui);
}
.error {
  color: var(--signal-text);
  font-size: var(--fs-ui);
  font-weight: var(--fw-medium);
}
.paste {
  justify-self: stretch;
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
}
@media (max-width: 560px) {
  .opt {
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--s-3);
  }
}
</style>
