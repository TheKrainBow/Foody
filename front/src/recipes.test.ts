import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findLink, formatDuration, formatQuantity, knownIngredients, parseQuantity, suggestIngredients, type Recipe, type Unit } from './recipes.ts';

const recipe = (...ingredients: [string, Unit][]) =>
  ({ ingredients: ingredients.map(([name, unit]) => ({ name, unit, quantity: 1 })) }) as Recipe;

test('formats', () => {
  assert.deepEqual([50, 60, 65, 80].map(formatDuration), ['50 min', '1 h', '1 h 05', '1 h 20']);
  assert.equal(formatQuantity(1.5, 'l'), '1,5 l');
  assert.equal(formatQuantity(3, 'piece'), '3');
});

test('parses quantities', () => {
  assert.deepEqual(['1,5', ' 200 ', '0.25'].map(parseQuantity), [1.5, 200, 0.25]);
  assert.deepEqual(['', '0', '-1', 'abc', '1,2345', '1e3'].map(parseQuantity), [null, null, null, null, null, null]);
});

test('finds the link in what was pasted', () => {
  assert.equal(findLink('Regarde ! https://vm.tiktok.com/ZM1/ sur TikTok'), 'https://vm.tiktok.com/ZM1/');
  assert.deepEqual(['lasagnes', 'https://', 'marmiton.org/x'].map(findLink), [null, null, null]);
});

test('suggests what the household already uses', () => {
  const known = knownIngredients([
    recipe(['Oignons', 'piece'], ['Crème fraîche', 'cl'], ['Pâtes', 'g']),
    recipe(['oignons', 'g'], ['Oignons', 'piece'], ['Pâte', 'piece'], ['Poireaux', 'piece']),
  ]);
  assert.deepEqual(known[0], { name: 'Oignons', unit: 'piece' });
  const names = (typed: string) => suggestIngredients(typed, known).map(({ name }) => name);
  assert.deepEqual(names('oign'), ['Oignons']);
  assert.deepEqual(names('creme'), ['Crème fraîche']);
  assert.deepEqual(names('pat'), ['Pâte', 'Pâtes']);
  assert.deepEqual(names('Oignons'), []);
  assert.deepEqual(names(' '), []);
});
