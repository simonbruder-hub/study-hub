<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { app, currentPlan, dataset, plannedOfferings } from "../state/app";
import { addPlan, newPlan, plansState, uniqueName } from "../state/plans";
import { prefs } from "../state/prefs";
import { toast } from "../state/toasts";
import { buildIcs, firstOccurrence } from "../domain/ics";
import { DAYS_SHORT, plural } from "../domain/time";
import type { PersonalEvent, Plan } from "../domain/types";
import BaseDialog from "./BaseDialog.vue";
import Arrow from "./Arrow.vue";

const open = computed(() => app.ui.dialog === "export");
const done = ref<null | "ics" | "backup">(null);
const failed = ref<null | "ics" | "backup">(null);
const importError = ref("");

watch(open, (o) => {
  if (o) {
    done.value = null;
    failed.value = null;
    importError.value = "";
  }
});

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Byte`;
  return `${(bytes / 1024).toFixed(1).replace(".", ",")} KB`;
}

const ics = computed(() => {
  const ds = dataset.value;
  const plan = currentPlan.value;
  if (!ds || !plan) return null;
  const res = buildIcs({
    planName: plan.name,
    term: ds.term,
    offerings: plannedOfferings.value,
    events: plan.events,
    weeks: prefs.icsWeeks,
  });
  return { ...res, size: new Blob([res.text]).size };
});

const firstDay = computed(() => {
  const ds = dataset.value;
  if (!ds) return "";
  const d = firstOccurrence(ds.term.start, 0);
  return `${DAYS_SHORT[0]} ${d.toLocaleDateString("de-CH", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" })}`;
});

const backup = computed(() => {
  const text = JSON.stringify({ app: "semesterplaner", version: 1, exportedAt: new Date().toISOString(), plans: plansState.plans }, null, 2);
  const date = new Date().toISOString().slice(0, 10);
  return { text, size: new Blob([text]).size, filename: `semesterplaner-sicherung-${date}.json` };
});

function download(text: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function downloadIcs() {
  failed.value = null;
  try {
    if (!ics.value) throw new Error("kein Plan");
    download(ics.value.text, ics.value.filename, "text/calendar;charset=utf-8");
    done.value = "ics";
  } catch {
    failed.value = "ics";
  }
}

function downloadBackup() {
  failed.value = null;
  try {
    download(backup.value.text, backup.value.filename, "application/json");
    done.value = "backup";
  } catch {
    failed.value = "backup";
  }
}

async function printPlan() {
  app.ui.dialog = "";
  app.ui.mobileTab = "plan";
  await nextTick();
  setTimeout(() => window.print(), 250);
}

function step(delta: number) {
  prefs.icsWeeks = Math.min(20, Math.max(1, prefs.icsWeeks + delta));
}

async function onBackupFile(e: Event) {
  importError.value = "";
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (file.size > 2_000_000) {
    importError.value = "Die Datei ist zu gross für eine Sicherung (max. 2 MB).";
    return;
  }
  try {
    const data = JSON.parse(await file.text()) as { app?: string; plans?: Plan[] };
    if (data.app !== "semesterplaner" || !Array.isArray(data.plans)) throw new Error("format");
    let n = 0;
    for (const p of data.plans) {
      if (typeof p?.name !== "string" || !Array.isArray(p.items)) continue;
      const items = p.items.filter((k): k is string => typeof k === "string").slice(0, 80);
      const events = (Array.isArray(p.events) ? p.events : []).filter(isValidEvent).slice(0, 80);
      addPlan(newPlan(uniqueName(p.name.slice(0, 80)), String(p.term ?? ""), String(p.revision ?? ""), items, events, p.extras), false);
      n++;
    }
    if (n === 0) throw new Error("leer");
    toast(`${plural(n, "Plan", "Pläne")} aus «${file.name}» hinzugefügt.`, { kind: "success" });
  } catch {
    importError.value = "Diese Datei ist keine gültige Semesterplaner-Sicherung.";
  }
}

function isValidEvent(e: unknown): e is PersonalEvent {
  const x = e as Partial<PersonalEvent> | null;
  return (
    !!x &&
    typeof x.name === "string" &&
    Number.isInteger(x.weekday) && x.weekday! >= 0 && x.weekday! <= 6 &&
    Number.isFinite(x.start) && Number.isFinite(x.end) && x.start! < x.end! &&
    x.start! >= 0 && x.end! <= 24 * 3600
  );
}
</script>

<template>
  <BaseDialog :open="open" title="Export" subtitle="Alle Dateien entstehen direkt in deinem Browser." width="640px" @close="app.ui.dialog = ''">
    <div class="options">
      <!-- 01 Kalender -->
      <section class="opt" aria-labelledby="ex-cal">
        <h3 id="ex-cal" class="opt-head"><span class="num">01</span>Kalender</h3>
        <div class="opt-body">
          <p>Wochentermine als Serien für Outlook, Google oder Apple Kalender.</p>

          <div class="stepper-row">
            <span id="weeks-label" class="field-label">Semesterwochen</span>
            <div class="stepper" role="group" aria-labelledby="weeks-label">
              <button type="button" class="btn square" aria-label="Eine Woche weniger" :disabled="prefs.icsWeeks <= 1" @click="step(-1)">
                <span class="glyph" aria-hidden="true">−</span>
              </button>
              <output class="tabular" aria-live="polite">{{ prefs.icsWeeks }}</output>
              <button type="button" class="btn square" aria-label="Eine Woche mehr" :disabled="prefs.icsWeeks >= 20" @click="step(1)">
                <span class="glyph" aria-hidden="true">+</span>
              </button>
            </div>
            <span class="meta">ab {{ firstDay }}</span>
          </div>

          <div v-if="ics" class="file">
            <div class="file-info">
              <b>{{ ics.filename }}</b>
              <span class="meta">iCalendar (.ics) · {{ fmtSize(ics.size) }} · {{ plural(ics.series, "Serientermin", "Serientermine") }}</span>
            </div>
            <button type="button" class="btn primary" :disabled="ics.series === 0" @click="downloadIcs">
              {{ done === "ics" ? "Nochmals laden" : "Herunterladen" }}
            </button>
          </div>
          <p v-if="ics && ics.series === 0" class="meta">Dein Plan hat noch keine Wochentermine.</p>
          <p v-if="done === 'ics'" class="ok" role="status">
            <span class="sq" aria-hidden="true" />
            <span>
              Gespeichert, meist im Ordner <b>Downloads</b>. Doppelklick öffnet die Datei im Standard-Kalender. Google Kalender:
              Einstellungen, Importieren.
            </span>
          </p>
          <p v-if="failed === 'ics'" class="error" role="alert">
            Export fehlgeschlagen. <button type="button" class="link" @click="downloadIcs">Erneut versuchen</button>
          </p>
        </div>
      </section>

      <!-- 02 Drucken -->
      <section class="opt" aria-labelledby="ex-print">
        <h3 id="ex-print" class="opt-head"><span class="num">02</span>Drucken</h3>
        <div class="opt-body">
          <p>Querformat A4. Für ein PDF im Druckdialog «Als PDF speichern» wählen.</p>
          <button type="button" class="btn act" @click="printPlan">Druckdialog öffnen <Arrow /></button>
        </div>
      </section>

      <!-- 03 Sicherung -->
      <section class="opt" aria-labelledby="ex-backup">
        <h3 id="ex-backup" class="opt-head"><span class="num">03</span>Sicherung</h3>
        <div class="opt-body">
          <p>Deine Pläne liegen nur in diesem Browser. Mit einer Sicherung nimmst du sie auf ein anderes Gerät mit.</p>
          <div class="file">
            <div class="file-info">
              <b>{{ backup.filename }}</b>
              <span class="meta">JSON · {{ fmtSize(backup.size) }} · {{ plural(plansState.plans.length, "Plan", "Pläne") }}</span>
            </div>
            <button type="button" class="btn" @click="downloadBackup">Sichern</button>
          </div>
          <p v-if="done === 'backup'" class="ok" role="status">
            <span class="sq" aria-hidden="true" /><span>Gespeichert im Ordner <b>Downloads</b>.</span>
          </p>
          <p v-if="failed === 'backup'" class="error" role="alert">
            Sicherung fehlgeschlagen. <button type="button" class="link" @click="downloadBackup">Erneut versuchen</button>
          </p>
          <label class="btn quiet restore">
            Sicherung laden …
            <input type="file" accept="application/json,.json" class="sr-only" @change="onBackupFile" />
          </label>
          <p v-if="importError" class="error" role="alert">{{ importError }}</p>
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
/* Nummer und Titel links, Inhalt rechts */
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
.opt-body > p {
  color: var(--ink-2);
  font-size: var(--fs-ui);
}
.stepper-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-2) var(--s-3);
}
.stepper {
  display: inline-flex;
  align-items: center;
  gap: var(--s-2);
}
output {
  min-width: 2.25rem;
  font-size: var(--fs-h2);
  font-weight: var(--fw-head);
  text-align: center;
}
.file {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--s-3);
  justify-self: stretch;
  padding-block: var(--s-3);
  border-block: var(--rule-w) solid var(--rule);
}
.file-info {
  display: grid;
  min-width: 0;
}
.file-info b {
  overflow: hidden;
  font-size: var(--fs-ui);
  font-weight: var(--fw-medium);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ok,
.error {
  font-size: var(--fs-ui);
}
.ok {
  display: flex;
  align-items: baseline;
  gap: var(--s-2);
}
.sq {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-mark);
  background: var(--ink);
}
.error {
  color: var(--signal-text);
  font-weight: var(--fw-medium);
}
.link {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font-weight: var(--fw-strong);
  text-decoration: underline;
  text-underline-offset: 0.22em;
  cursor: pointer;
}
.restore,
.act {
  margin-left: calc(-1 * var(--s-4));
}
.act {
  margin-left: 0;
}
@media (max-width: 560px) {
  .opt {
    grid-template-columns: minmax(0, 1fr);
    row-gap: var(--s-3);
  }
  .file {
    grid-template-columns: minmax(0, 1fr);
  }
  .file .btn {
    width: 100%;
  }
}
</style>
