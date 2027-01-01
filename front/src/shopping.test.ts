import assert from 'node:assert/strict';
import { test } from 'node:test';

import { addPending, applyChanges, byAisle, type Line, type Pending, type Shopping } from './shopping.ts';

const flour: Line = { key: 'farine|g', name: 'Farine', aisle: 'Épicerie', quantity: 1.5, unit: 'kg', amount: 1500, taken: null, sources: [{ name: 'Quiche', quantity: 1 }, { name: 'Crêpes', quantity: 0.5 }] };
const list: Shopping = { aisles: ['Frais', 'Épicerie', 'Autres'], lines: [flour], extras: [{ id: '1', name: 'Pain', aisle: 'Autres', ticked: false }] };
const item = (shopping: Shopping, id: string) => byAisle(shopping).flatMap(({ items }) => items).find((found) => found.id === id)!;

test('groups by aisle, with where quantities come from', () => {
  assert.deepEqual(byAisle(list).map(({ aisle }) => aisle), ['Épicerie', 'Autres']);
  assert.equal(item(list, 'farine|g').quantity, '1,5 kg');
  assert.equal(item(list, 'farine|g').detail, 'Quiche 1 kg + Crêpes 0,5 kg');
});

test('ticks, and unticks when more is needed', () => {
  const ticked = applyChanges(list, [item(list, 'farine|g').toggle]);
  assert.equal(item(ticked, 'farine|g').ticked, true);
  assert.deepEqual(item(ticked, 'farine|g').toggle, { kind: 'take', key: 'farine|g', taken: null });
  const short = item({ ...list, lines: [{ ...flour, taken: 750 }] }, 'farine|g');
  assert.equal(short.ticked, false);
  assert.match(short.detail, /^Déjà pris : 0,75 kg\. Quiche/);
  assert.equal(item({ ...list, lines: [{ ...flour, taken: 2000 }] }, 'farine|g').ticked, true);
});

test('items added by hand and aisles', () => {
  const added = applyChanges(list, [{ kind: 'extra', id: '2', name: 'Piles', ticked: false }, { kind: 'aisle', name: ' piles', aisle: 'Frais' }, { kind: 'remove', id: '1' }]);
  assert.deepEqual(added.extras, [{ id: '2', name: 'Piles', aisle: 'Frais', ticked: false }]);
  assert.equal(applyChanges(added, [item(added, '2').toggle]).extras[0].ticked, true);
});

test('only the last change of an item is kept, week by week', () => {
  const take = (start: string, taken: number | null): Pending => ({ start, change: { kind: 'take', key: 'farine|g', taken } });
  const pending = [take('a', 1), take('b', 1), take('a', null)].reduce(addPending, []);
  assert.deepEqual(pending, [take('b', 1), take('a', null)]);
  const extra: Pending = { start: 'a', change: { kind: 'extra', id: '1', name: 'Pain', ticked: true } };
  const removal: Pending = { start: 'a', change: { kind: 'remove', id: '1' } };
  assert.deepEqual(addPending([extra], removal), [removal]);
});
