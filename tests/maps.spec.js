import { test, expect, PAGES } from './helpers/fixtures.js';

test('map data remains available as a visible table', async ({ page }) => {
  await page.goto(PAGES.collaboratorsMap);
  await expect(page.locator('#map')).toHaveAttribute('data-map-state', 'ready');
  await page.getByRole('button', { name: 'Show data', exact: true }).click();
  await expect(page.locator('#map-data table tbody tr')).toHaveCount(56);
  await expect(page.locator('#map-data .rb-people-list a')).toHaveCount(93);
  await expect(page.locator('#map-data')).toBeVisible();
  await page.getByRole('button', { name: 'Show map', exact: true }).click();
  await expect(page.locator('#map')).toBeVisible();
});

test('location search supports keyboard selection and dismissal', async ({ page }) => {
  await page.goto(PAGES.locations);
  await expect(page.locator('#map')).toHaveAttribute('data-map-state', 'ready');
  const search = page.getByRole('combobox', { name: 'Search locations' });
  await search.fill('mosq');
  await expect(page.locator('#search-results [role=option]').first()).toBeVisible();
  await search.press('ArrowDown');
  const selectedName = await page.locator('#search-results [aria-selected=true] span').first().textContent();
  await search.press('Enter');
  await expect(page.locator('.maplibregl-popup')).toBeVisible();
  await expect(page.locator('.maplibregl-popup')).toContainText(selectedName);
  await search.fill('church');
  await search.press('Escape');
  await expect(search).toHaveAttribute('aria-expanded', 'false');
});

test('hovering and clicking a circle address that institution alone', async ({ page }) => {
  await page.goto(PAGES.collaboratorsMap);
  await expect(page.locator('#map')).toHaveAttribute('data-map-state', 'ready');
  const target = await page.waitForFunction(() => {
    const map = document.querySelector('#map').remobokoMap;
    if (!map.getLayer('collaborators-circles')) return null;
    const box = map.getCanvas().getBoundingClientRect();
    // A circle that nothing overlaps, on the map or above it.
    for (const feature of map.queryRenderedFeatures({ layers: ['collaborators-circles'] })) {
      const point = map.project(feature.geometry.coordinates);
      const alone = map.queryRenderedFeatures([[point.x - 8, point.y - 8], [point.x + 8, point.y + 8]], { layers: ['collaborators-circles'] }).length === 1;
      const spot = { x: box.x + point.x, y: box.y + point.y };
      if (alone && document.elementFromPoint(spot.x, spot.y) === map.getCanvas()) return { ...spot, name: feature.properties.affiliation };
    }
    return null;
  }).then((handle) => handle.jsonValue());
  const highlighted = () => page.locator('#map').evaluate((node) => {
    const map = node.remobokoMap;
    const ids = map.queryRenderedFeatures({ layers: ['collaborators-circles'] }).filter((feature) => feature.state.hover).map((feature) => feature.id);
    return new Set(ids).size;
  });
  await page.mouse.move(target.x, target.y);
  await expect.poll(highlighted).toBe(1);
  await page.mouse.click(target.x, target.y);
  await expect(page.locator('.maplibregl-popup')).toContainText(target.name);
  await expect(page.locator('.maplibregl-popup .rb-people-list li')).not.toHaveCount(0);
});

test('an open popup is never covered by the map controls', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a desktop embed size');
  await page.setViewportSize({ width: 700, height: 450 });
  await page.goto(PAGES.universities);
  await expect(page.locator('#map')).toHaveAttribute('data-map-state', 'ready');
  await page.locator('.rb-logo-marker').first().press('Enter');
  const popup = page.locator('.maplibregl-popup');
  await expect(popup).toBeVisible();
  // Lay the basemap switch over the popup's close button; the button must stay on top.
  await expect.poll(() => page.evaluate(() => {
    const close = document.querySelector('.maplibregl-popup-close-button').getBoundingClientRect();
    const middle = [close.x + close.width / 2, close.y + close.height / 2];
    const tools = document.querySelector('#tools-card');
    tools.style.transform = '';
    const from = tools.querySelector('.rb-seg').getBoundingClientRect();
    tools.style.transform = `translate(${close.x - from.x - 10}px, ${close.y - from.y - 5}px)`;
    const moved = tools.querySelector('.rb-seg').getBoundingClientRect();
    const overlaps = moved.left < middle[0] && moved.right > middle[0] && moved.top < middle[1] && moved.bottom > middle[1];
    return overlaps && document.elementFromPoint(...middle).className;
  })).toBe('maplibregl-popup-close-button');
});

test('location search finds types and countries in English and French', async ({ page }) => {
  await page.goto(PAGES.locations);
  const search = page.getByRole('combobox', { name: 'Search locations' });
  const options = page.locator('#search-results [role=option]');
  await expect(search).toBeEnabled();
  for (const [query, detail] of [['church', 'Church'], ['église togo', 'Church · Togo'], ['togo', 'Togo'], ['lycee', 'School']]) {
    await search.fill(query);
    await expect(options.first()).toContainText(detail);
  }
  await search.fill('zzz');
  await expect(options).toHaveText(['No location matches']);
});

test.describe('graceful map failures', () => {
  test.use({ allowAppErrors: true });

  test('a failed map module still exposes the research data', async ({ page }) => {
    await page.route('**/vendor/maplibre-gl.mjs', (route) => route.abort('failed'));
    await page.goto(PAGES.collaboratorsMap);
    await expect(page.getByRole('heading', { name: 'Collaborators by affiliation', exact: true })).toBeVisible();
    await expect(page.locator('#map-status')).toContainText(/map|unavailable|load/i);
    // The table is generated before loading the optional rendering module.
    await expect(page.locator('#map-data table tbody tr')).toHaveCount(56);
    if (!await page.locator('#map-data').isVisible()) {
      await page.getByRole('button', { name: 'Show data', exact: true }).click();
    }
    await expect(page.locator('#map-data')).toBeVisible();
  });

  test('empty collaborator data has an explicit state', async ({ page }) => {
    await page.route('**/Data/Collaborators_data.json', (route) => route.fulfill({ json: [] }));
    await page.goto(PAGES.collaboratorsMap);
    await expect(page.locator('#map')).toHaveAttribute('data-map-state', 'empty');
    await expect(page.locator('#map-status')).toContainText(/no|empty/i);
    await expect(page.getByRole('heading', { name: 'Collaborators by affiliation', exact: true })).toBeVisible();
  });
});
