/**
 * Kleiner localStorage-Cache. Jeder Zugriff ist abgesichert: In privaten Fenstern oder bei
 * vollem Speicher funktioniert die App weiter, nur eben ohne Cache.
 */
const PREFIX = "studyhub.planer.cache.";
const LECTURE_INDEX = `${PREFIX}lectures.index`;
const MAX_LECTURE_ENTRIES = 5;

export interface CacheEntry<T> {
  savedAt: number;
  value: T;
}

export function readCache<T>(key: string): CacheEntry<T> | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (typeof parsed?.savedAt !== "number" || parsed.value === undefined) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCache<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: Date.now(), value }));
    return true;
  } catch {
    return false;
  }
}

function removeCache(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* egal */
  }
}

/** Vorlesungsdaten pro Revision: nur die letzten paar behalten (LRU). */
export function writeLectureCache<T>(key: string, value: T) {
  let index: string[] = [];
  try {
    index = JSON.parse(localStorage.getItem(LECTURE_INDEX) ?? "[]");
    if (!Array.isArray(index)) index = [];
  } catch {
    index = [];
  }
  index = [key, ...index.filter((k) => k !== key)];
  while (index.length > MAX_LECTURE_ENTRIES) removeCache(index.pop()!);
  if (!writeCache(key, value)) {
    // Speicher voll: alles ausser dem neuesten Eintrag wegwerfen und nochmals versuchen
    index.slice(1).forEach(removeCache);
    index = [key];
    writeCache(key, value);
  }
  try {
    localStorage.setItem(LECTURE_INDEX, JSON.stringify(index));
  } catch {
    /* egal */
  }
}
