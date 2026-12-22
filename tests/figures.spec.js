// Every published URL must keep loading, render its marks from the JSON
// data, and throw no errors, on desktop and on a phone.
import { test, expect, PAGES } from './helpers/fixtures.js';

function trackErrors(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
  return errors;
}

test('index lists every figure', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(PAGES.index);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Remoboko interactive figures');
  const links = page.locator('.figures a');
  await expect(links).toHaveCount(8);
  for (const href of await links.evaluateAll((as) => as.map((a) => a.getAttribute('href')))) {
    const res = await page.request.get(href);
    expect(res.ok(), `${href} should resolve`).toBeTruthy();
  }
  expect(errors).toEqual([]);
});

test('collaborators by country draws 24 bars summing to 93', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(PAGES.byCountry);
  await expect(page.locator('#plot svg .rows > g')).toHaveCount(24);
  const values = await page.locator('#plot svg text.rb-value').allTextContents();
  expect(values.reduce((s, v) => s + Number(v), 0)).toBe(93);
  await page.getByRole('button', { name: 'Show as table' }).click();
  await expect(page.locator('.rb-table tbody tr')).toHaveCount(24);
  expect(errors).toEqual([]);
});

test('collaborators by gender draws one proportion bar summing to 100%', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(PAGES.byGender);
  await expect(page.locator('#plot svg rect.rb-mark')).toHaveCount(2);
  await expect(page.locator('#desc')).toContainText('35 of the 93');
  const shares = await page.locator('#plot svg text.seg-value').allTextContents();
  expect(shares.map((s) => Number(s.split('· ')[1].replace('%', ''))).reduce((a, b) => a + b, 0)).toBe(100);
  await page.getByRole('button', { name: 'Show as table' }).click();
  await expect(page.locator('.rb-table tbody tr')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('activities over time stacks eight series and switches to years', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(PAGES.overTime);
  await expect(page.locator('.rb-legend .rb-key')).toHaveCount(8);
  await expect(page.locator('#plot svg rect.rb-mark').first()).toBeVisible();
  const quarterBands = await page.locator('#plot svg rect.rb-hit').count();
  expect(quarterBands).toBeGreaterThan(20);
  await page.getByRole('button', { name: 'By year' }).click();
  await expect(page.locator('#plot svg rect.rb-hit')).toHaveCount(8);
  // Hiding a series keeps the others' colours (colour follows the entity)
  const seriesFills = (gs) => gs.map((g) => g.getAttribute('fill')).filter((f) => f !== 'none');
  const before = await page.locator('#plot svg g[fill]').evaluateAll(seriesFills);
  await page.locator('.rb-legend .rb-key').first().click();
  const after = await page.locator('#plot svg g[fill]').evaluateAll(seriesFills);
  expect(after).toEqual(before.slice(1));
  expect(errors).toEqual([]);
});

test('treemap shows every type and zooms into one', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(PAGES.treemap);
  await expect(page.locator('#plot svg g.cell')).toHaveCount(12);
  await page.locator('#plot svg g.cell').first().click();
  await expect(page.locator('#crumbs li')).toHaveCount(2);
  await expect(page.locator('#plot svg g.cell').first()).toBeVisible();
  await page.locator('#crumbs button').first().click();
  await expect(page.locator('#plot svg g.cell')).toHaveCount(12);
  await expect(page.locator('#crumbs')).toBeHidden();
  // Focus stays off the cells for pointer users, so nothing is dimmed once the pointer leaves.
  await page.mouse.move(0, 0);
  await expect(page.locator('#plot svg g.cell.is-dim')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('timeline draws 37 events and filters by theme', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(PAGES.timeline);
  await expect(page.locator('#plot svg g.event')).toHaveCount(37);
  await page.getByRole('button', { name: 'Religion' }).click();
  await expect(page.locator('#plot svg g.event')).toHaveCount(14);
  expect(errors).toEqual([]);
});

// Places shown as their own pin, or inside a badge grouping nearby places.
const representedPlaces = (page) => page.evaluate(() => [...document.querySelectorAll('.rb-pin')].filter((pin) => !pin.hidden).length
  + [...document.querySelectorAll('.rb-cluster')].reduce((sum, group) => sum + Number(group.dataset.count), 0));

for (const [name, url] of [['locations map', PAGES.locations], ['points of interest', PAGES.pointsOfInterest]]) {
  test(`${name} places 33 pins with search and country toggles`, async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto(url);
    await expect(page.locator('.rb-pin')).toHaveCount(33);
    await expect.poll(() => representedPlaces(page)).toBe(33);
    await page.getByRole('combobox', { name: 'Search locations' }).fill('mosq');
    await expect(page.locator('#search-results li').first()).toContainText(/mosq/i);
    const toggle = page.locator('#legend-card .rb-card-toggle');
    if (await toggle.isVisible()) await toggle.click();
    await page.locator('#legend-card .rb-key', { hasText: 'Togo' }).click();
    await expect.poll(() => representedPlaces(page)).toBe(33 - 14);
    expect(errors).toEqual([]);
  });
}

test('grouped nearby places expand into their own pins from the keyboard', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(PAGES.locations);
  await expect(page.locator('#map')).toHaveAttribute('data-map-state', 'ready');
  const group = page.locator('.rb-cluster').first();
  await expect(group).toBeVisible();
  const ids = (await group.getAttribute('data-ids')).split(' ');
  await expect(group).toHaveAccessibleName(new RegExp(`^${ids.length} nearby places in`));
  await group.focus();
  await group.press('Enter');
  const shownMembers = () => page.evaluate((members) => members.filter((id) => {
    const pin = document.querySelector(`.rb-pin[data-id="${CSS.escape(id)}"]`);
    return pin && !pin.hidden;
  }).length, ids);
  await expect.poll(shownMembers).toBeGreaterThan(0);
  await expect(page.locator('.rb-pin:focus, .rb-cluster:focus')).toHaveCount(1);
  await expect.poll(() => representedPlaces(page)).toBe(33);
  expect(errors).toEqual([]);
});

test('universities map places four logos', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(PAGES.universities);
  await expect(page.locator('.rb-logo-marker')).toHaveCount(4);
  await expect(page.locator('.rb-uni-list button')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('collaborators map describes 93 people at 56 institutions', async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto(PAGES.collaboratorsMap);
  await expect(page.locator('#title-card .rb-desc').first()).toContainText('93 collaborators at 56 institutions');
  await expect(page.locator('.rb-size-key li')).toHaveCount(3);
  await expect(page.locator('#map')).toHaveAttribute('data-map-state', 'ready');
  await expect(page.locator('#map')).toHaveAttribute('data-feature-count', '56');
  await expect(page.locator('#map')).toHaveAttribute('data-headcount', '93');
  await expect.poll(() => page.locator('#map').evaluate((node) => {
    const map = node.remobokoMap;
    return Boolean(map.getLayer('collaborators-circles') && map.isSourceLoaded('collaborators'));
  })).toBe(true);
  const sourceCounts = await page.locator('#map').evaluate(async (node) => {
    const data = await node.remobokoMap.getSource('collaborators').getData();
    return { institutions: data.features.length, people: data.features.reduce((sum, feature) => sum + feature.properties.count, 0) };
  });
  expect(sourceCounts).toEqual({ institutions: 56, people: 93 });
  await expect.poll(() => page.locator('#map').evaluate((node) =>
    node.remobokoMap.queryRenderedFeatures({ layers: ['collaborators-circles'] }).length)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await expect.poll(() => page.locator('#map').evaluate((node) => node.remobokoMap.getStyle()?.name)).toBe('fixture:dark');
  await expect(page.locator('#map')).toHaveAttribute('data-map-state', 'ready');
  await expect.poll(() => page.locator('#map').evaluate((node) => Boolean(
    node.remobokoMap.getLayer('collaborators-circles') && node.remobokoMap.isSourceLoaded('collaborators'),
  ))).toBe(true);
  await expect.poll(() => page.locator('#map').evaluate((node) =>
    node.remobokoMap.queryRenderedFeatures({ layers: ['collaborators-circles'] }).length)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
