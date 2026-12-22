import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { COUNTRY_COLORS, CATEGORICAL, OTHER_COLOR, SEQ_COLOR, FONT_FAMILY } from '../../assets/tokens.js';

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

test('the browser, stylesheet and print figures use the same colours', async () => {
  const css = await read('assets/remoboko.css');
  const token = (name) => css.match(new RegExp(`--rb-${name}:\\s*([^;]+);`))?.[1];
  assert.deepEqual([token('benin'), token('togo'), token('west-africa')], Object.values(COUNTRY_COLORS));
  assert.deepEqual(CATEGORICAL.map((_, i) => token(`cat-${i + 1}`)), CATEGORICAL);
  assert.equal(token('other'), OTHER_COLOR);
  assert.equal(token('seq'), SEQ_COLOR);
  assert.equal(token('font'), FONT_FAMILY);

  const python = await read('viz_common.py');
  const block = (name) => python.match(new RegExp(`^${name} = ([^=]*?)(?=\\n\\w)`, 'm'))[1];
  const colours = (text) => text.match(/#[0-9a-f]{6}/g);
  for (const [country, colour] of Object.entries(COUNTRY_COLORS)) assert.ok(block('COUNTRY_HEX').includes(`'${country}': '${colour}'`), country);
  assert.deepEqual(colours(block('QUALITATIVE_PALETTE')), CATEGORICAL);
  assert.deepEqual(colours(block('OTHER_COLOR')), [OTHER_COLOR]);
  assert.deepEqual(colours(block('TEXT_COLOR')), [token('ink')]);
});
