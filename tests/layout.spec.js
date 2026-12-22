// A common blog embed (700 × 450): nothing covered, clipped or overlapping.
// The accessibility checks run at each project's own size.
import { readFile } from 'node:fs/promises';
import { test, expect, PAGES } from './helpers/fixtures.js';

const axeSource = await readFile(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const MAPS = ['locations', 'pointsOfInterest', 'universities', 'collaboratorsMap'];

const ready = async (page, name) => {
  await page.goto(PAGES[name]);
  if (MAPS.includes(name)) await expect(page.locator('#map')).toHaveAttribute('data-map-state', 'ready');
  else if (name !== 'index') await expect(page.locator('#plot svg [data-key]').first()).toBeVisible();
};

for (const name of Object.keys(PAGES)) {
  test(`${name} has no detectable accessibility problems`, async ({ page }) => {
    await ready(page, name);
    await page.evaluate(axeSource);
    const violations = await page.evaluate(async () => (await window.axe.run()).violations
      .map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).slice(0, 3).join(', ')}`));
    expect(violations).toEqual([]);
  });
}

test.describe('in a 700 × 450 embed', () => {
  test.use({ viewport: { width: 700, height: 450 } });
  test.skip(({ isMobile }) => isMobile, 'a desktop embed size');

  for (const name of MAPS) {
    test(`${name} controls are never covered`, async ({ page }) => {
      await ready(page, name);
      const covered = () => page.evaluate(() => [...document.querySelectorAll('.maplibregl-ctrl button, #tools-card button, #tools-card input, .rb-card-toggle')]
        .filter((control) => control.offsetWidth).filter((control) => {
          const box = control.getBoundingClientRect();
          return !control.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
        }).map((control) => control.className || control.textContent));
      expect(await covered()).toEqual([]);
      await page.locator('#legend-card .rb-card-toggle').click();
      expect(await covered(), 'with the legend open').toEqual([]);
    });
  }

  test('the gender table is readable without scrolling inside the plot', async ({ page }) => {
    await ready(page, 'byGender');
    await page.getByRole('button', { name: 'Show as table' }).click();
    const hidden = await page.locator('.rb-table-wrap').evaluate((node) => node.scrollHeight - node.clientHeight);
    expect(hidden).toBeLessThanOrEqual(1);
    const height = () => page.locator('#plot').evaluate((node) => node.offsetHeight);
    const open = await height();
    await page.getByRole('button', { name: 'Show as chart' }).click();
    await expect.poll(height).toBeLessThan(open);
  });

  test('the longest name list stays inside the frame', async ({ page }) => {
    await ready(page, 'byCountry');
    await page.locator('#plot [data-key]').first().focus();
    const tooltip = page.locator('.rb-tooltip');
    await expect(tooltip).toBeVisible();
    const box = await tooltip.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(450);
  });
});

for (const [width, layout] of [[1100, 'axis'], [830, 'axis'], [820, 'list'], [700, 'list'], [360, 'list']]) {
  test(`timeline text and dots never overlap at ${width}px`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height: 700 });
    await ready(page, 'timeline');
    await expect(page.locator('#plot > svg')).toHaveClass(layout === 'list' ? /is-list/ : /^(?!.*is-list)/);
    const overlaps = await page.evaluate(() => {
      const rect = (node) => node.getBoundingClientRect();
      const texts = [...document.querySelectorAll('.event-text, .event-date, .rb-axis .tick text')]
        .map((node) => ({ name: node.textContent, boxes: [...(node.querySelectorAll('tspan').length ? node.querySelectorAll('tspan') : [node])].map(rect) }));
      const dots = [...document.querySelectorAll('.event-dot')].map((node) => ({ name: 'dot', boxes: [rect(node)] }));
      const touch = (a, b) => a.boxes.some((p) => b.boxes.some((q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1
        && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3));
      return texts.flatMap((text, i) => texts.slice(i + 1).concat(dots).filter((other) => touch(text, other)).map((other) => `${text.name} / ${other.name}`));
    });
    expect(overlaps).toEqual([]);
  });
}

test('year labels stay apart on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await ready(page, 'overTime');
  const gaps = await page.evaluate(() => {
    const labels = [...document.querySelectorAll('#plot svg text')].filter((node) => /^(20|’)\d\d(\d\d)?$/.test(node.textContent)).map((node) => node.getBoundingClientRect());
    return labels.slice(1).map((box, i) => box.left - labels[i].right);
  });
  expect(gaps.length).toBe(7);
  expect(Math.min(...gaps)).toBeGreaterThan(4);
});

test.describe('entrance', () => {
  test.use({ reducedMotion: 'no-preference' });
  test('a chart that sets its own height still animates once', async ({ page }) => {
    await page.addInitScript(() => {
      window.widths = new Set();
      const sample = () => {
        const bar = document.querySelector('#plot path.rb-mark');
        if (bar) window.widths.add(Math.round(bar.getBBox().width));
        window.requestAnimationFrame(sample);
      };
      window.requestAnimationFrame(sample);
    });
    await page.goto(PAGES.byCountry);
    await expect.poll(() => page.evaluate(() => window.widths.size)).toBeGreaterThan(3);
  });
});
