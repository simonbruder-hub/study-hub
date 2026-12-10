/**
 * Eigenes Domänenmodell. Die UI kennt nur diese Typen, nie die API-DTOs.
 */

export type DeliveryType = "onsite" | "online" | "hybrid" | "external" | "flipped";

export interface Lecturer {
  short: string;
  name: string; // "Vorname Nachname", Fallback: Kürzel
}

export interface Module {
  pk: number;
  short: string;
  name: string;
  ects: number | null;
  msp: boolean;
  courses: string[];
  internalId: string | null;
}

export interface Session {
  weekday: number; // 0 = Mo … 5 = Sa
  start: number; // Sekunden seit Mitternacht
  end: number;
  rooms: string[];
  lecturers: Lecturer[];
  block: boolean;
  type: DeliveryType;
}

export interface OfferingFlags {
  partTime: boolean; // berufsbegleitend (bb)
  english: boolean;
  context: boolean;
  firstPhase: boolean;
}

/** Eine Klasse eines Moduls in einer Stundenplan-Revision, z.B. „gdb“ in Klasse „2Da“. */
export interface Offering {
  key: string; // "<kürzel>|<klasse>", stabil über Revisionen hinweg
  module: Module;
  className: string;
  sessions: Session[];
  weekly: Session[]; // nur wöchentliche Termine
  isBlock: boolean; // reines Blockmodul
  hasBlockPart: boolean;
  rooms: string[];
  lecturers: Lecturer[];
  type: DeliveryType;
  flags: OfferingFlags;
}

export interface Revision {
  pk: number;
  name: string;
  exportDate: number;
  updatedDate: number;
  changes: string;
}

export interface Term {
  pk: number;
  name: string; // "27FS"
  start: number;
  end: number;
  revisions: Revision[]; // neueste zuerst
}

export type DataSource = "network" | "cache" | "snapshot";

export interface Dataset {
  term: Term;
  revision: Revision;
  offerings: Offering[];
  byKey: Map<string, Offering>;
  byModule: Map<string, Offering[]>;
  /** Alle Module des Katalogs nach Kürzel, auch solche ohne Termine */
  modules: Map<string, Module>;
  /** Module ohne Termine in dieser Revision (Projekte, Thesis usw.), nach Kürzel sortiert */
  unscheduled: Module[];
  courses: string[];
  source: DataSource;
}

export interface PersonalEvent {
  id: string;
  name: string;
  weekday: number;
  start: number;
  end: number;
}

export interface Plan {
  id: string;
  name: string;
  term: string; // Semestername, z.B. "27FS"
  /** Revision, gegen die der Plan zuletzt geprüft wurde. */
  revision: string;
  items: string[]; // Offering-Keys
  /** Module ohne Termine (Kürzel), z.B. Projekte: zählen bei ECTS und MSP, stehen nicht im Kalender */
  extras: string[];
  events: PersonalEvent[];
  updatedAt: number;
}
