import assert from 'node:assert/strict';
import { test } from 'node:test';

import { describeAway, toggleAway } from './schedule.ts';

test('toggles one meal only', () => {
  const lunch = toggleAway([], 2, 'midi');
  const both = toggleAway(lunch, 2, 'soir');
  assert.deepEqual(both, [{ weekday: 2, slot: 'midi' }, { weekday: 2, slot: 'soir' }]);
  assert.deepEqual(toggleAway(both, 2, 'midi'), [{ weekday: 2, slot: 'soir' }]);
});

test('describes the usual week', () => {
  const [monday, tuesday, sunday] = [1, 2, 7].map((weekday) => ({ weekday, slot: 'midi' as const }));
  assert.equal(describeAway([]), 'Prend tous ses repas à la maison');
  assert.equal(describeAway([tuesday]), 'Mange dehors le mardi midi');
  assert.equal(describeAway([monday, sunday]), 'Mange dehors le lundi midi et le dimanche midi');
  assert.equal(describeAway([monday, tuesday, sunday]), 'Mange dehors 3 repas par semaine');
});
