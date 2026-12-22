import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { vendorFiles } from '../../scripts/vendor.mjs';

const root = new URL('../../', import.meta.url);

test('published libraries and fonts match the installed versions', async () => {
  const expected = await vendorFiles();
  const target = new URL('assets/vendor/', root);
  assert.deepEqual((await readdir(target)).sort(), [...expected.keys()].sort());
  for (const [name, bytes] of expected) {
    assert.ok(bytes.equals(await readFile(new URL(name, target))), `${name} is out of date: run "npm run vendor"`);
  }
});

test('pages load no script, stylesheet or font from another site', async () => {
  // Hidden folders (.venv, tool caches) hold other people's HTML, not published pages.
  const pages = (await readdir(root, { recursive: true }))
    .map((path) => path.replaceAll('\\', '/'))
    .filter((path) => path.endsWith('.html') && !/(^|\/)\.|node_modules|playwright-report|test-results/.test(path));
  assert.equal(pages.length, 10);
  for (const path of pages) {
    const html = await readFile(new URL(encodeURI(path), root), 'utf8');
    assert.doesNotMatch(html, /<(?:link|script)\b[^>]*(?:href|src)="https?:/, path);
    assert.match(html, /<main[\s>]/, `${path} has a main landmark`);
  }
});
