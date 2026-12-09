/**
 * Register aller Designs.
 *
 * Neues Design hinzufügen:
 * 1. swiss.css kopieren, z. B. nach nacht.css, und den Selektor auf
 *    :root[data-design="nacht"] bzw. :root[data-design="nacht"][data-scheme="dark"] ändern.
 * 2. Alle Variablen mit eigenen Werten füllen. Komponenten lesen nur diese Variablen.
 * 3. Optional: Feinschliff für Formen, die keine Variable abdeckt (Beispiel: wald.css).
 * 4. Die Datei unten importieren und in DESIGNS eintragen.
 * Ab zwei Einträgen erscheint die Auswahl «Design» in der Kopfzeile.
 */
import "./swiss.css";
import "./wald.css";

export interface DesignInfo {
  /** Wert für data-design am <html>-Element */
  id: string;
  /** Name in der Auswahl */
  name: string;
  /** Eine Zeile Beschreibung */
  note: string;
}

export const DESIGNS = [
  { id: "swiss", name: "Swiss", note: "Raster, 1-px-Linien, eine Signalfarbe" },
  { id: "wald", name: "Wald", note: "Modulplaner-Aufbau in Waldgrün, runde Formen nach der Mittelpunkt-Regel" },
] as const satisfies readonly DesignInfo[];

export type DesignId = (typeof DESIGNS)[number]["id"];

export const DEFAULT_DESIGN: DesignId = "swiss";

export function isDesignId(v: unknown): v is DesignId {
  return DESIGNS.some((d) => d.id === v);
}
