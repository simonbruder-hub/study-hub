import { reactive, watch } from "vue";
import type { SortMode } from "../domain/search";
import { load, save } from "./storage";

interface Prefs {
  course: string;
  completed: string[]; // Modul-Kürzel, die du schon bestanden hast
  view: "week" | "list";
  sort: SortMode; // Modulliste: A bis Z oder nach Semester
  icsWeeks: number;
}

const KEY = "studyhub.planer.prefs.v1";

export const prefs = reactive<Prefs>({
  course: "",
  completed: [],
  view: "week",
  sort: "az",
  icsWeeks: 14,
  ...load<Partial<Prefs>>(KEY, {}),
});

watch(prefs, () => save(KEY, prefs), { deep: true });

// Hell/Dunkel und Design: siehe state/appearance.ts

export function toggleCompleted(short: string) {
  const i = prefs.completed.indexOf(short);
  if (i >= 0) prefs.completed.splice(i, 1);
  else prefs.completed.push(short);
}
