/**
 * Form der Antworten der Modulplaner-API v2, so wie sie tatsächlich ausgeliefert werden
 * (geprüft gegen https://modulplaner.technik.fhnw.ch/api am 08.12.2026).
 *
 * Nur diese Datei und `normalize.ts` kennen die API. Ändert sich die API, wird nur hier angepasst.
 */

export interface ListResponse<T> {
  data: T[];
  count: number;
}

export interface TermDTO {
  pk: number;
  name: string; // z.B. "27FS"
  start_date: number; // Unix-Sekunden
  end_date: number;
}

export interface RevisionDTO {
  pk: number;
  name: string; // z.B. "version 05"
  term_pk: number;
  export_date: number;
  last_update_date: number;
  changes: string;
}

export interface LectureDateDTO {
  start_date: number;
  end_date: number;
}

export interface LectureDTO {
  pk: number;
  module_pk: number;
  class: string;
  weekday: number; // 0 = Montag
  starts: number; // Sekunden seit Mitternacht
  ends: number;
  rooms?: string[];
  lecturers?: number[];
  lecture_series_type: number; // 0 vor Ort, 1 online, 2 hybrid, 3 extern, 4 flipped
  lecture_execution_method: number; // 0 wöchentlich, 1 Block
  dates?: LectureDateDTO[];
  part_of_other_classes?: string[];
  import_pk?: number;
}

export interface ModuleDTO {
  pk: number;
  short: string | null;
  name: string;
  courses?: number[];
  internal_module_pk?: string | null;
  ects?: number | null;
  marks?: number[]; // 1 = Modulschlussprüfung (MSP)
  category?: string | null;
  sub_category?: string | null;
}

export interface LecturerDTO {
  pk: number;
  short: string;
  surname: string;
  first_name: string;
}

export interface CourseDTO {
  pk: number;
  school: string;
  name: string;
}
