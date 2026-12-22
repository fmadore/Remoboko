import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatcher } from '../../assets/search.js';

const match = createMatcher([
  { item: 'aumonerie', name: 'Aumônerie catholique', keywords: 'Togo church église paroisse' },
  { item: 'mosquee', name: 'Mosquée de Zongo', keywords: 'Benin mosque mosquée' },
  { item: 'togo-ville', name: 'Church of Togoville', keywords: 'Togo church église' },
]);

test('search ignores accents and case, and finds places by type or country', () => {
  assert.deepEqual(match('AUMONERIE'), ['aumonerie']);
  assert.deepEqual(match('mosquee'), ['mosquee']);
  assert.deepEqual(match('eglise'), ['aumonerie', 'togo-ville']);
  assert.deepEqual(match('benin'), ['mosquee']);
});

test('every word must match, and names come before keywords', () => {
  assert.deepEqual(match('paroisse togo'), ['aumonerie']);
  assert.deepEqual(match('church benin'), []);
  assert.deepEqual(match('church'), ['togo-ville', 'aumonerie']);
});

test('one letter or none searches nothing', () => {
  assert.deepEqual(match('m'), []);
  assert.deepEqual(match('  '), []);
});
