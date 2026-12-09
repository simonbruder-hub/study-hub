import { reactive } from "vue";
import { DEFAULT_DESIGN, DESIGNS, isDesignId, type DesignId } from "../styles/designs";

/**
 * Darstellung: welches Design und ob hell oder dunkel.
 * Am <html>-Element stehen danach immer data-design="<id>" und data-scheme="light|dark".
 * web/planer/index.html setzt beides schon vor dem ersten Paint aus denselben Schlüsseln.
 */
export type Scheme = "auto" | "light" | "dark";

const DESIGN_KEY = "studyhub.planer.design";
const SCHEME_KEY = "studyhub.planer.scheme";

const media = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* privater Modus: dann eben nicht gespeichert */
  }
}

function initialScheme(): Scheme {
  const s = read(SCHEME_KEY);
  return s === "light" || s === "dark" ? s : "auto";
}

function initialDesign(): DesignId {
  const d = read(DESIGN_KEY);
  return isDesignId(d) ? d : DEFAULT_DESIGN;
}

export const appearance = reactive<{ design: DesignId; scheme: Scheme }>({
  design: initialDesign(),
  scheme: initialScheme(),
});

export const designs = DESIGNS;

export const SCHEME_LABEL: Record<Scheme, string> = { auto: "Auto", light: "Hell", dark: "Dunkel" };
const NEXT_SCHEME: Record<Scheme, Scheme> = { auto: "light", light: "dark", dark: "auto" };

export function resolvedScheme(): "light" | "dark" {
  if (appearance.scheme !== "auto") return appearance.scheme;
  return media?.matches ? "dark" : "light";
}

function apply() {
  const root = document.documentElement;
  root.dataset.design = appearance.design;
  root.dataset.scheme = resolvedScheme();
}

export function setDesign(id: DesignId) {
  appearance.design = id;
  write(DESIGN_KEY, id);
  apply();
}

export function setScheme(s: Scheme) {
  appearance.scheme = s;
  write(SCHEME_KEY, s);
  apply();
}

export function cycleScheme() {
  setScheme(NEXT_SCHEME[appearance.scheme]);
}

export function initAppearance() {
  apply();
  media?.addEventListener("change", () => {
    if (appearance.scheme === "auto") apply();
  });
}
