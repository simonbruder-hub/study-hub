<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { app, dataset, readOnly, selectPlan } from "../state/app";
import { addPlan, deletePlan, duplicatePlan, newPlan, plansState, renamePlan, uniqueName } from "../state/plans";
import { toast } from "../state/toasts";
import { fmtRelative, plural, termLabel } from "../domain/time";
import BaseDialog from "./BaseDialog.vue";

const open = computed(() => app.ui.dialog === "plans");
const editingId = ref<string | null>(null);
const editName = ref("");
const newName = ref("");
const newTerm = ref("");

watch(open, (o) => {
  if (o) {
    editingId.value = null;
    newName.value = "";
    newTerm.value = dataset.value?.term.name ?? app.terms[0]?.name ?? "";
  }
});

const groups = computed(() => {
  const order = new Map(app.terms.map((t, i) => [t.name, i]));
  const byTerm = new Map<string, typeof plansState.plans>();
  for (const p of plansState.plans) {
    const list = byTerm.get(p.term);
    if (list) list.push(p);
    else byTerm.set(p.term, [p]);
  }
  return [...byTerm.entries()]
    .sort((a, b) => (order.get(a[0]) ?? 99) - (order.get(b[0]) ?? 99))
    .map(([term, plans]) => ({ term, plans: [...plans].sort((a, b) => b.updatedAt - a.updatedAt) }));
});

async function pick(id: string) {
  app.ui.dialog = "";
  if (readOnly.value) app.shared = null;
  await selectPlan(id);
}

async function startEdit(id: string, name: string) {
  editingId.value = id;
  editName.value = name;
  await nextTick();
  (document.getElementById(`rename-${id}`) as HTMLInputElement | null)?.select();
}

function commitEdit() {
  if (editingId.value && editName.value.trim()) renamePlan(editingId.value, editName.value);
  editingId.value = null;
}

function dup(id: string) {
  const copy = duplicatePlan(id);
  if (copy) toast(`«${copy.name}» angelegt.`, { kind: "success" });
}

function del(id: string, name: string) {
  const wasActive = plansState.activeId === id;
  const undo = deletePlan(id);
  if (!undo) return;
  if (plansState.plans.length === 0) {
    const t = app.terms[0];
    addPlan(newPlan("Mein Plan", t?.name ?? "", t?.revisions[0]?.name ?? ""));
  }
  if (wasActive) void selectPlan(plansState.activeId);
  toast(`Plan «${name}» gelöscht.`, {
    action: {
      label: "Rückgängig",
      run: () => {
        undo();
        void selectPlan(plansState.activeId);
      },
    },
  });
}

async function create() {
  const term = app.terms.find((t) => t.name === newTerm.value) ?? app.terms[0];
  if (!term) return;
  const plan = newPlan(uniqueName(newName.value.trim() || `Plan ${termLabel(term.name)}`), term.name, term.revisions[0].name);
  addPlan(plan);
  app.ui.dialog = "";
  if (readOnly.value) app.shared = null;
  await selectPlan(plan.id);
  toast(`Plan «${plan.name}» angelegt.`, { kind: "success" });
}
</script>

<template>
  <BaseDialog :open="open" title="Pläne" subtitle="Gespeichert in diesem Browser." width="600px" @close="app.ui.dialog = ''">
    <div class="groups">
      <section v-for="g in groups" :key="g.term" :aria-label="termLabel(g.term)">
        <h3 class="kicker group-head">{{ termLabel(g.term) }}</h3>
        <ul>
          <li v-for="p in g.plans" :key="p.id" class="plan" :class="{ active: p.id === plansState.activeId && !readOnly }">
            <form v-if="editingId === p.id" class="rename" @submit.prevent="commitEdit">
              <input
                :id="`rename-${p.id}`"
                v-model="editName"
                class="input"
                maxlength="60"
                aria-label="Neuer Name"
                @keydown.esc.stop.prevent="editingId = null"
              />
              <button type="submit" class="btn primary">Speichern</button>
              <button type="button" class="btn quiet" @click="editingId = null">Abbrechen</button>
            </form>
            <template v-else>
              <button
                type="button"
                class="p-main"
                :aria-current="p.id === plansState.activeId && !readOnly ? 'true' : undefined"
                @click="pick(p.id)"
              >
                <span class="mark" aria-hidden="true" />
                <span class="p-text">
                  <b>{{ p.name }}</b>
                  <small>
                    {{ plural(p.items.length, "Klasse", "Klassen")
                    }}<template v-if="p.extras.length"> · {{ plural(p.extras.length, "Modul ohne Termine", "Module ohne Termine") }}</template>
                    · {{ plural(p.events.length, "Termin", "Termine") }} · geändert
                    {{ fmtRelative(p.updatedAt) }}
                  </small>
                </span>
              </button>
              <div class="p-actions">
                <button type="button" class="btn sm quiet" :aria-label="`${p.name} umbenennen`" @click="startEdit(p.id, p.name)">
                  Umbenennen
                </button>
                <button type="button" class="btn sm quiet" :aria-label="`${p.name} duplizieren`" @click="dup(p.id)">Kopie</button>
                <button type="button" class="btn sm quiet del" :aria-label="`${p.name} löschen`" @click="del(p.id, p.name)">
                  Löschen
                </button>
              </div>
            </template>
          </li>
        </ul>
      </section>
    </div>

    <form class="new" @submit.prevent="create">
      <h3 class="kicker group-head">Neuer Plan</h3>
      <div class="new-row">
        <input
          v-model="newName"
          class="input"
          maxlength="60"
          placeholder="Name, z. B. «Ohne Freitag»"
          aria-label="Name des neuen Plans"
        />
        <select v-model="newTerm" class="select term" aria-label="Semester">
          <option v-for="t in app.terms" :key="t.pk" :value="t.name">{{ termLabel(t.name) }}</option>
        </select>
        <button type="submit" class="btn primary">Anlegen</button>
      </div>
    </form>
  </BaseDialog>
</template>

<style scoped>
.groups {
  display: grid;
  gap: var(--s-5);
}
.group-head {
  padding-top: var(--s-2);
  padding-bottom: var(--s-2);
  border-top: var(--rule-w) solid var(--rule-strong);
}
.plan {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-1) var(--s-2);
  border-top: var(--rule-w) solid var(--rule);
}
.p-main {
  flex: 1 1 260px;
  display: flex;
  align-items: center;
  gap: var(--s-3);
  min-width: 0;
  min-height: 56px;
  padding: var(--s-2) 0;
  border: 0;
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.p-main:hover b {
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.22em;
}
/* Markierung statt Radio-Knopf: gefüllt = aktiver Plan. Form aus --radius-mark */
.mark {
  flex: none;
  width: 14px;
  height: 14px;
  border: var(--rule-w) solid var(--ink);
  border-radius: var(--radius-mark);
}
.plan.active .mark {
  background: var(--accent);
  border-color: var(--accent);
}
.p-text {
  display: grid;
  min-width: 0;
}
.p-text b {
  overflow: hidden;
  font-weight: var(--fw-strong);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.p-text small {
  color: var(--ink-3);
  font-size: var(--fs-sm);
}
.p-actions {
  display: flex;
  margin-left: auto;
}
.p-actions .btn {
  padding-inline: var(--s-2);
}
.del:hover {
  color: var(--signal-text);
}
.rename {
  flex: 1;
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
  padding-block: var(--s-2);
}
.rename .input {
  flex: 1 1 200px;
}
.new {
  margin-top: var(--s-6);
}
.new-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--s-2);
  padding-top: var(--s-2);
}
.new-row .input {
  flex: 1 1 200px;
}
.term {
  width: auto;
}
</style>
