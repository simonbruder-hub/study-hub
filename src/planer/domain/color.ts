/**
 * Stabile Farbe pro Modul: Hash des Kürzels → Farbton (24 Stufen à 15°).
 * Helligkeit und Sättigung kommen aus den CSS-Tokens (oklch), damit Kontrast in Hell und Dunkel stimmt.
 */
export function hueFor(short: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < short.length; i++) {
    h ^= short.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ((h >>> 0) % 24) * 15;
}

export function moduleStyle(short: string): Record<string, string> {
  return { "--hue": String(hueFor(short)) };
}
