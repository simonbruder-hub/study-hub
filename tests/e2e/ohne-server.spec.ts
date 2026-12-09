/**
 * Produktions-Build ohne Supabase-Variablen, so wie die Website vor der Einrichtung aussieht.
 * Erwartet einen Build ohne VITE_SUPABASE_URL (wie in der CI; lokal ohne .env.local bauen).
 */
import { expect, test } from '@playwright/test';

test('Ohne Supabase: Startseite läuft, die Ablage meldet «noch nicht verbunden»', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Study Hub', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Zur Ablage' }).click();
  await expect(page.getByText('Die Ablage ist noch nicht mit ihrem Server verbunden.')).toBeVisible();
});

test('PWA: Manifest und Icons sind erreichbar', async ({ request }) => {
  const res = await request.get('manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const manifest = await res.json();
  expect(manifest.name).toBe('Study Hub');
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
});

test('Formelbuch läuft ohne Server: Knotenseite mit Formeln', async ({ page }) => {
  await page.goto('/#/k/rc-laden');
  await expect(page.getByRole('heading', { name: 'Laden eines Kondensators (RC)', level: 1 })).toBeVisible();
  await expect(page.locator('.formula-box .katex').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Analogie: Speicher mit Zeitkonstante' })).toBeVisible();
});

test('Semesterplaner: Eintrag im App-Menü, ohne Stundenpläne ein klarer Hinweis', async ({ page, request }) => {
  const manifest = await (await request.get('manifest.webmanifest')).json();
  expect(manifest.shortcuts.map((s: { name: string }) => s.name)).toContain('Semesterplaner');
  // Wie vor dem ersten Lauf der stündlichen Action: noch keine Dateien in planer/daten/
  await page.route('**/planer/daten/*.json', (route) => route.fulfill({ status: 404 }));
  await page.goto('planer/');
  await expect(page.getByText('Hier liegen noch keine Stundenpläne.')).toBeVisible();
  // Die Seite liegt eine Ebene tiefer, das Manifest muss trotzdem gefunden werden
  const href = await page.locator('link[rel="manifest"]').evaluate((l) => (l as HTMLLinkElement).href);
  expect((await request.get(href)).ok(), href).toBe(true);
});
