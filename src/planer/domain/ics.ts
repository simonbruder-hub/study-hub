import { DAYS_SHORT, fmtRange } from "./time";
import type { Offering, PersonalEvent, Term } from "./types";

/**
 * iCalendar-Export (RFC 5545) mit wöchentlichen Serienterminen in Europe/Zurich.
 * Funktioniert mit Outlook, Google Kalender und Apple Kalender.
 */

const VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  "TZID:Europe/Zurich",
  "BEGIN:DAYLIGHT",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "DTSTART:19700329T020000",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "BEGIN:STANDARD",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "DTSTART:19701025T030000",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "END:VTIMEZONE",
];

export function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Zeilen auf 75 Oktette falten (RFC 5545 §3.1). */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // Folgezeilen beginnen mit einem Leerzeichen
    if (bytes + b > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += b;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function localStamp(date: Date, sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(h)}${pad(m)}00`;
}

function utcStamp(d: Date): string {
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

/** Erster Kalendertag (UTC-Datum) ab Semesterbeginn, der auf den Wochentag fällt (0 = Mo). */
export function firstOccurrence(termStartUnix: number, weekday: number): Date {
  // Semesterbeginn wird als Mitternacht UTC geliefert; das Datum zählt, nicht die Uhrzeit.
  const start = new Date(termStartUnix * 1000);
  const base = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  const startDow = (base.getUTCDay() + 6) % 7; // 0 = Mo
  const delta = (weekday - startDow + 7) % 7;
  return new Date(base.getTime() + delta * 86400000);
}

/** Manche Modulnamen enthalten schon «(MSP)»; im Titel soll es nur einmal stehen. */
function withoutMsp(name: string): string {
  return name.replace(/\s*\(MSP\)/gi, "").trim() || name;
}

export interface IcsInput {
  planName: string;
  term: Term;
  offerings: Offering[];
  events: PersonalEvent[];
  weeks: number;
  now?: Date;
}

export interface IcsResult {
  text: string;
  series: number;
  filename: string;
}

export function buildIcs(input: IcsInput): IcsResult {
  const now = input.now ?? new Date();
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Semesterplaner//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(`${input.planName} (${input.term.name})`)}`,
    "X-WR-TIMEZONE:Europe/Zurich",
    ...VTIMEZONE,
  ];
  let series = 0;

  const addEvent = (uid: string, weekday: number, start: number, end: number, summary: string, location: string, description: string) => {
    const day = firstOccurrence(input.term.start, weekday);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}@semesterplaner`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART;TZID=Europe/Zurich:${localStamp(day, start)}`,
      `DTEND;TZID=Europe/Zurich:${localStamp(day, end)}`,
      `RRULE:FREQ=WEEKLY;COUNT=${Math.max(1, Math.round(input.weeks))}`,
      `SUMMARY:${escapeText(summary)}`,
    );
    if (location) lines.push(`LOCATION:${escapeText(location)}`);
    if (description) lines.push(`DESCRIPTION:${escapeText(description)}`);
    lines.push("END:VEVENT");
    series++;
  };

  for (const o of input.offerings) {
    o.weekly.forEach((s, i) => {
      addEvent(
        `${input.term.name}-${o.key}-${i}`.replace(/[^A-Za-z0-9-]/g, "_"),
        s.weekday,
        s.start,
        s.end,
        // MSP direkt im Titel, damit man es im Kalender ohne Aufklappen sieht
        `${o.module.short}${o.module.msp ? " (MSP)" : ""}: ${o.module.msp ? withoutMsp(o.module.name) : o.module.name}`,
        s.rooms.join(", "),
        [
          `Klasse ${o.className}`,
          `${DAYS_SHORT[s.weekday]} ${fmtRange(s.start, s.end)}`,
          s.lecturers.length ? `Dozierende: ${s.lecturers.map((l) => l.name).join(", ")}` : "",
          [o.module.ects != null ? `${o.module.ects} ECTS` : "", o.module.msp ? "mit Modulschlussprüfung (MSP)" : ""]
            .filter(Boolean)
            .join(" · "),
        ]
          .filter(Boolean)
          .join("\n"),
      );
    });
  }
  for (const e of input.events) {
    addEvent(`${input.term.name}-ev-${e.id}`.replace(/[^A-Za-z0-9-]/g, "_"), e.weekday, e.start, e.end, e.name, "", "Eigener Termin");
  }
  lines.push("END:VCALENDAR");

  const safeName = input.planName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return {
    text: lines.map(foldLine).join("\r\n") + "\r\n",
    series,
    filename: `stundenplan-${input.term.name}${safeName ? `-${safeName}` : ""}.ics`,
  };
}
