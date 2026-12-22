import { test as base, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// The pages, libraries and fonts are all served from this repository. Only map
// tiles are replaced, so source/layer and export bugs still fail these tests.
export const test = base.extend({
  allowAppErrors: [false, { option: true }],
  deterministicNetwork: [async ({ context }, use) => {
    const unexpected = [];
    await context.route('https://**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'tiles.openfreemap.org' && url.pathname.startsWith('/styles/')) {
        return route.fulfill({ json: {
          version: 8,
          name: `fixture:${url.pathname.split('/').at(-1)}`,
          sources: {},
          layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#f6f7f8' } }],
        } });
      }
      unexpected.push(url.href);
      return route.abort('blockedbyclient');
    });
    await use();
    expect(unexpected, 'Unexpected external request: pin or explicitly fixture this dependency').toEqual([]);
  }, { auto: true }],
  appErrors: [async ({ page, allowAppErrors }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await use(errors);
    if (!allowAppErrors) expect(errors, 'Browser errors').toEqual([]);
  }, { auto: true }],
});

export { expect };

export const PAGES = {
  index: 'index.html',
  locations: 'Book_DeGruyter/Maps/UAC_UL_locations_map.html',
  pointsOfInterest: 'Book_DeGruyter/Maps/points_of_interest.html',
  universities: 'Book_DeGruyter/Maps/universities_map.html',
  timeline: 'Book_DeGruyter/Timeline/index.html',
  byCountry: 'Final report/collaborators_by_country.html',
  byGender: 'Final report/collaborators_gender.html',
  collaboratorsMap: 'Final report/collaborators_map.html',
  treemap: 'Final report/treemap_chart.html',
  overTime: 'Final report/activities_type_over_time.html',
};

export async function download(page, name) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name, exact: true }).click();
  const result = await pending;
  expect(await result.failure()).toBeNull();
  return { filename: result.suggestedFilename(), bytes: await readFile(await result.path()) };
}
