export const DAYS_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
export const DAYS_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

export function fmtTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function fmtRange(start: number, end: number): string {
  return `${fmtTime(start)}-${fmtTime(end)}`;
}

/** "08:15" → Sekunden; ungültig → null */
export function parseTime(value: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 3600 + min * 60;
}

/** "27FS" → "FS 2027", "26HS" → "HS 2026" */
export function termLabel(name: string): string {
  const m = /^(\d{2})(FS|HS)$/.exec(name);
  if (!m) return name;
  return `${m[2]} 20${m[1]}`;
}

export function termLongLabel(name: string): string {
  const m = /^(\d{2})(FS|HS)$/.exec(name);
  if (!m) return name;
  return `${m[2] === "FS" ? "Frühlingssemester" : "Herbstsemester"} 20${m[1]}`;
}

export function fmtDate(unixSec: number): string {
  return new Date(unixSec * 1000).toLocaleDateString("de-CH", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** "1 Klasse" / "3 Klassen" */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function fmtRelative(ms: number, now = Date.now()): string {
  const diff = Math.max(0, now - ms);
  const min = Math.round(diff / 60000);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  const h = Math.round(min / 60);
  if (h < 24) return `vor ${h} Std.`;
  const d = Math.round(h / 24);
  return d === 1 ? "vor 1 Tag" : `vor ${d} Tagen`;
}

export function durationHours(sec: number): string {
  const h = sec / 3600;
  return Number.isInteger(h) ? `${h}` : h.toFixed(1).replace(".", ",");
}
