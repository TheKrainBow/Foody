import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addDays, dayLabel, describeEaters, mealLabel, mondayOf, today, weekLabel, type Meal } from './week.ts';

test('days and weeks', () => {
  assert.equal(mondayOf('2027-01-10'), '2027-01-04');
  assert.equal(mondayOf('2027-01-04'), '2027-01-04');
  assert.equal(addDays('2027-03-27', 2), '2027-03-29'); // clock change
  assert.equal(addDays('2026-12-28', 7), '2027-01-04');
  assert.equal(today(new Date(2027, 0, 4, 0, 5)), '2027-01-04');
});

test('labels', () => {
  assert.equal(weekLabel('2027-01-04'), '4 au 10 janvier');
  assert.equal(weekLabel('2026-12-28'), '28 décembre au 3 janvier');
  assert.equal(dayLabel('2027-01-05'), 'Mardi 5');
  assert.equal(mealLabel({ day: '2027-01-05', slot: 'midi' }), 'Mardi midi');
});

test('who eats what', () => {
  const members = ['Mathieu', 'Camille', 'Léo', 'Zoé'].map((displayName) => ({ id: displayName[0], displayName, avatarUrl: null }));
  const meal = (...eaters: string[]): Meal => ({
    day: '2027-01-05',
    slot: 'midi',
    dishes: eaters.map((ids, index) => ({ recipeId: String(index), name: '', photoUrl: null, memberIds: [...ids] })),
  });
  assert.equal(describeEaters(meal('MCLZ'), members), 'Toute la famille');
  assert.equal(describeEaters(meal('CL', 'Z'), members), 'Sans Mathieu, autre plat pour Zoé');
  assert.equal(describeEaters(meal('MC', 'L', 'Z'), members), 'Autre plat pour Léo et Zoé');
  assert.equal(describeEaters(meal('M'), members), 'Sans Camille, Léo et Zoé');
  assert.equal(describeEaters(meal(), members), '');
  assert.equal(describeEaters(meal('M'), members.slice(0, 1)), '');
});
