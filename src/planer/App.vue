<script setup lang="ts">
import { onBeforeUnmount, onMounted } from "vue";
import { app, boot } from "./state/app";
import TopBar from "./components/TopBar.vue";
import UpdateBanner from "./components/UpdateBanner.vue";
import PlannerPanel from "./components/PlannerPanel.vue";
import ModuleBrowser from "./components/ModuleBrowser.vue";
import MobileTabs from "./components/MobileTabs.vue";
import DetailDrawer from "./components/DetailDrawer.vue";
import EventDialog from "./components/EventDialog.vue";
import RevisionsDialog from "./components/RevisionsDialog.vue";
import ChangesDialog from "./components/ChangesDialog.vue";
import ExportDialog from "./components/ExportDialog.vue";
import ShareDialog from "./components/ShareDialog.vue";
import PlansDialog from "./components/PlansDialog.vue";
import ToastHost from "./components/ToastHost.vue";
import Arrow from "./components/Arrow.vue";

function retry() {
  app.phase = "loading";
  app.error = "";
  void boot();
}

// „/“ springt in die Modulsuche
function onKey(e: KeyboardEvent) {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target as HTMLElement | null;
  if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
  if (document.querySelector("dialog[open]")) return;
  e.preventDefault();
  app.ui.mobileTab = "modules";
  requestAnimationFrame(() => document.getElementById("module-search")?.focus());
}
onMounted(() => window.addEventListener("keydown", onKey));
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <TopBar />
  <main class="shell">
    <UpdateBanner v-if="app.phase === 'ready'" />

    <section v-if="app.phase === 'loading'" class="state" role="status" aria-live="polite">
      <div class="progress" aria-hidden="true"><span /></div>
      <div class="state-body">
        <p class="kicker"><span class="num">00</span>Laden</p>
        <h1 class="state-title">Stundenpläne werden geladen</h1>
        <p class="state-text">Aktuelle Daten der Modulplaner-API. Ohne Verbindung gilt der zuletzt gespeicherte Stand.</p>
      </div>
    </section>

    <section v-else-if="app.phase === 'error'" class="state" role="alert">
      <div class="state-body">
        <p class="kicker signal">Keine Verbindung</p>
        <h1 class="state-title">Stundenpläne nicht erreichbar</h1>
        <p class="state-text">{{ app.error }}</p>
        <p class="meta">Nach dem ersten erfolgreichen Laden funktioniert der Planer auch offline mit dem gespeicherten Stand.</p>
        <button type="button" class="btn primary" @click="retry">Erneut versuchen <Arrow /></button>
      </div>
    </section>

    <div v-else class="workspace" :data-tab="app.ui.mobileTab">
      <PlannerPanel class="pane pane-plan" />
      <ModuleBrowser class="pane pane-modules no-print" />
    </div>
  </main>

  <MobileTabs v-if="app.phase === 'ready'" />
  <DetailDrawer />
  <EventDialog />
  <RevisionsDialog />
  <ChangesDialog />
  <ExportDialog />
  <ShareDialog />
  <PlansDialog />
  <ToastHost />
</template>

<style scoped>
/* Ein Raster für Kopfzeile, Statuszeile und Arbeitsfläche:
   links der Plan (weiss), rechts die Module (Warmgrau), dazwischen eine 1-px-Linie. */
.workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr) var(--modules-w);
  align-items: start;
}
/* Der Plan bleibt beim Scrollen der Modulliste stehen; ist er höher als der
   Bildschirm (z. B. Abendkurse), scrollt er in sich. */
.pane-plan {
  position: sticky;
  top: var(--masthead-h);
  max-height: calc(100dvh - var(--masthead-h));
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
.pane-modules {
  align-self: stretch;
  min-height: calc(100dvh - var(--masthead-h));
  background: var(--surface-alt);
  border-left: var(--rule-w) solid var(--rule);
}

@media (max-width: 980px) {
  .shell {
    padding-bottom: calc(var(--tap) + 20px + env(safe-area-inset-bottom));
  }
  .workspace {
    grid-template-columns: minmax(0, 1fr);
  }
  .pane-plan {
    position: static;
    max-height: none;
    overflow: visible;
  }
  .pane-modules {
    border-left: 0;
  }
  .workspace[data-tab="plan"] .pane-modules,
  .workspace[data-tab="modules"] .pane-plan {
    display: none;
  }
}

/* Laden und Fehler */
.state {
  border-bottom: var(--rule-w) solid var(--rule);
}
.state-body {
  display: grid;
  justify-items: start;
  gap: var(--s-4);
  max-width: 760px;
  padding: var(--s-8) var(--gutter);
}
.state-title {
  font-size: var(--fs-display);
  font-weight: var(--fw-display);
  line-height: var(--lh-display);
  letter-spacing: var(--track-display);
}
.state-text {
  max-width: 56ch;
  font-size: var(--fs-lead);
  color: var(--ink-2);
}
.kicker.signal {
  color: var(--signal-text);
}
.state .btn {
  margin-top: var(--s-2);
}

/* Ladebalken: flache Linie, die durchläuft */
.progress {
  position: relative;
  height: 2px;
  overflow: hidden;
  background: var(--rule);
}
.progress span {
  position: absolute;
  inset: 0 auto 0 0;
  width: 28%;
  background: var(--fill);
  animation: run 1.3s var(--ease) infinite;
}
@keyframes run {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(360%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .progress span {
    animation: none;
  }
}

@media print {
  .workspace {
    display: block;
  }
  .pane-plan {
    position: static;
    max-height: none;
    overflow: visible;
  }
}
</style>
