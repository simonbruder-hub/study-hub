/**
 * Semesterplaner (eigene Seite unter planer/) mit erfundenen Stundenplänen: keine Daten der Hochschule im Repo.
 * Die Dateien in planer/daten/ kommen hier aus dem Test, so wie sie die stündliche Action ablegt.
 */
import { expect, test, type Page } from '@playwright/test';

const TERMS = {
  terms: [{ pk: 1, name: '27FS', start_date: 1802649600, end_date: 1813190400 }],
  revisions: { 1: [{ pk: 11, name: 'version 02', term_pk: 1, export_date: 1796428800, last_update_date: 1796428800, changes: '' }] },
  savedAt: Date.now() - 20 * 60_000,
};
const STATIC = {
  modules: [
    { pk: 100, short: 'tstm', name: 'Testmodul Stromkreise', courses: [5], ects: 3, marks: [1] },
    { pk: 101, short: 'prob', name: 'Probemodul Signale', courses: [5], ects: 3, marks: [] },
    // Ohne Termine, wie Projekte und Thesis
    { pk: 102, short: 'pro9T', name: 'Projekt 9 Teststudiengang', courses: [5], ects: 6, marks: [] },
  ],
  lecturers: [{ pk: 200, short: 'mus', surname: 'Muster', first_name: 'Max' }],
  courses: [{ pk: 5, school: 'Technik', name: 'Teststudiengang' }],
};
// Beide am Montag: 08:15 bis 09:45 und 09:00 bis 10:30, also ein Konflikt
const LECTURES = [
  { pk: 1000, module_pk: 100, class: '1Ia', weekday: 0, starts: 29700, ends: 35100, rooms: ['1.101'], lecturers: [200], lecture_series_type: 0, lecture_execution_method: 0 },
  { pk: 1001, module_pk: 101, class: '1Ib', weekday: 0, starts: 32400, ends: 37800, rooms: ['1.102'], lecturers: [200], lecture_series_type: 0, lecture_execution_method: 0 },
];

async function mitDaten(page: Page) {
  const files: Record<string, unknown> = { 'terms.json': TERMS, 'static.json': STATIC, 'lectures-1-11.json': LECTURES };
  await page.route('**/planer/daten/*.json', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    return name in files ? route.fulfill({ json: files[name] }) : route.fulfill({ status: 404 });
  });
}

async function zuDenModulen(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: /Module/ }).click();
}

test('Vom Study Hub in den Semesterplaner und zurück', async ({ page }) => {
  await mitDaten(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Semesterplaner' }).first().click();
  await expect(page).toHaveURL(/\/planer\/$/);
  await expect(page.getByRole('heading', { name: 'Mein Plan' })).toBeVisible();
  await expect(page.getByText('vor 20 Min.')).toBeVisible();
  await page.getByRole('link', { name: 'Zurück zum Study Hub' }).click();
  await expect(page.getByRole('heading', { name: 'Study Hub', level: 1 })).toBeVisible();
});

test('Module in den Plan nehmen, der Konflikt erscheint', async ({ page, isMobile }) => {
  await mitDaten(page);
  await page.goto('planer/');
  await zuDenModulen(page, isMobile);
  const suche = page.getByRole('searchbox', { name: 'Module durchsuchen' });
  await suche.fill('Strom');
  await page.getByRole('button', { name: 'tstm 1Ia zum Plan hinzufügen' }).click();
  await suche.fill('Signale');
  await page.getByRole('button', { name: 'prob 1Ib zum Plan hinzufügen' }).click();
  if (isMobile) await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: /Stundenplan/ }).click();
  await expect(page.locator('.stat', { hasText: 'Konflikte' }).locator('dd')).toHaveText('1');
  await expect(page.locator('.stat', { hasText: 'ECTS' }).locator('dd')).toHaveText('6');

  // Der Plan bleibt im Browser gespeichert
  await page.reload();
  await expect(page.locator('.stat', { hasText: 'Konflikte' }).locator('dd')).toHaveText('1');
});

test('Projekt ohne Termine aufnehmen, MSP steht beim Modul', async ({ page, isMobile }) => {
  await mitDaten(page);
  await page.goto('planer/');
  await zuDenModulen(page, isMobile);
  const suche = page.getByRole('searchbox', { name: 'Module durchsuchen' });
  await suche.fill('Strom');
  await page.getByRole('button', { name: 'tstm 1Ia zum Plan hinzufügen' }).click();
  await suche.fill('Projekt');
  await page.getByRole('button', { name: 'pro9T zum Plan hinzufügen' }).click();
  if (isMobile) await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: /Stundenplan/ }).click();
  await expect(page.locator('.stat', { hasText: 'ECTS' }).locator('dd')).toHaveText('9');

  // MSP direkt am Termin und in der Liste der Module, das Projekt ohne Termine nur in der Liste
  await expect(page.getByRole('button', { name: /^tstm .*mit Modulschlussprüfung/ })).toBeVisible();
  const liste = page.getByRole('region', { name: 'Module im Plan' });
  await expect(liste.getByRole('listitem').filter({ hasText: 'tstm' }).getByText('MSP', { exact: true })).toBeVisible();
  await expect(liste.getByRole('listitem').filter({ hasText: 'pro9T' })).toContainText('Ohne Termine');

  await page.reload();
  await expect(page.locator('.stat', { hasText: 'ECTS' }).locator('dd')).toHaveText('9');
  await liste.getByRole('button', { name: 'pro9T aus Plan entfernen' }).click();
  await expect(page.locator('.stat', { hasText: 'ECTS' }).locator('dd')).toHaveText('3');
});

test('Design Wald wählen, die Wahl bleibt', async ({ page }) => {
  await mitDaten(page);
  await page.goto('planer/');
  await expect(page.getByRole('heading', { name: 'Mein Plan' })).toBeVisible();
  await page.getByLabel('Design').selectOption('wald');
  await expect(page.locator('html')).toHaveAttribute('data-design', 'wald');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-design', 'wald');
});
