import { formatQuantity, searchKey, type Unit } from './recipes.ts';

/** `amount` is the quantity in g, ml or pieces; `taken` what is already in the basket, in the same unit. */
export type Line = {
  key: string;
  name: string;
  aisle: string;
  quantity: number;
  unit: Unit;
  amount: number;
  taken: number | null;
  sources: { name: string; quantity: number }[];
};
export type Extra = { id: string; name: string; aisle: string; ticked: boolean };
export type Shopping = { aisles: string[]; lines: Line[]; extras: Extra[] };

/** What the backend accepts: each change concerns one item, and can be sent twice without harm. */
export type Change =
  | { kind: 'take'; key: string; taken: number | null }
  | { kind: 'extra'; id: string; name: string; ticked: boolean }
  | { kind: 'remove'; id: string }
  | { kind: 'aisle'; name: string; aisle: string };
/** A change not received by the backend yet. */
export type Pending = { start: string; change: Change };

// Same rule as the backend: case and spaces only.
const nameKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

const target = (change: Change) =>
  change.kind === 'take' ? `take ${change.key}` : change.kind === 'aisle' ? `aisle ${nameKey(change.name)}` : `extra ${change.id}`;

/** Only the last change of an item matters. */
export const addPending = (pending: Pending[], added: Pending): Pending[] => [
  ...pending.filter(({ start, change }) => start !== added.start || target(change) !== target(added.change)),
  added,
];

/** The list as it will be once the backend has received these changes. */
export function applyChanges(list: Shopping, changes: Change[]): Shopping {
  return changes.reduce((current, change) => {
    switch (change.kind) {
      case 'take':
        return { ...current, lines: current.lines.map((line) => (line.key === change.key ? { ...line, taken: change.taken } : line)) };
      case 'extra': {
        const { id, name, ticked } = change;
        const known = current.extras.find((extra) => extra.id === id);
        // The backend guesses the aisle of a new item.
        const extra = { id, name, ticked, aisle: known?.aisle ?? current.aisles.at(-1) ?? '' };
        return { ...current, extras: known ? current.extras.map((item) => (item.id === id ? extra : item)) : [...current.extras, extra] };
      }
      case 'remove':
        return { ...current, extras: current.extras.filter(({ id }) => id !== change.id) };
      case 'aisle': {
        const move = <T extends { name: string; aisle: string }>(item: T) => (nameKey(item.name) === nameKey(change.name) ? { ...item, aisle: change.aisle } : item);
        return { ...current, lines: current.lines.map(move), extras: current.extras.map(move) };
      }
    }
  }, list);
}

/** A row of the screen: an ingredient or an item added by hand. */
export type Item = { id: string; name: string; aisle: string; ticked: boolean; quantity: string; detail: string; toggle: Change; removal?: Change };

function lineItem(line: Line): Item {
  const { key, name, aisle, quantity, unit, amount, taken, sources } = line;
  const ticked = taken !== null && taken >= amount;
  const from = sources.length > 1 ? sources.map((source) => `${source.name} ${formatQuantity(source.quantity, unit)}`).join(' + ') : (sources[0]?.name ?? '');
  // The meals changed after it was ticked: some is missing.
  const already = taken !== null && !ticked ? `Déjà pris : ${formatQuantity((taken * quantity) / amount, unit)}. ` : '';
  return { id: key, name, aisle, ticked, quantity: formatQuantity(quantity, unit), detail: already + from, toggle: { kind: 'take', key, taken: ticked ? null : amount } };
}

const extraItem = ({ id, name, aisle, ticked }: Extra): Item => ({
  id,
  name,
  aisle,
  ticked,
  quantity: '',
  detail: '',
  toggle: { kind: 'extra', id, name, ticked: !ticked },
  removal: { kind: 'remove', id },
});

/** The items by aisle, in the order of the shop, without the empty aisles. */
export function byAisle(list: Shopping): { aisle: string; items: Item[] }[] {
  const items = [...list.lines.map(lineItem), ...list.extras.map(extraItem)].sort((a, b) => searchKey(a.name).localeCompare(searchKey(b.name)));
  return list.aisles.map((aisle) => ({ aisle, items: items.filter((item) => item.aisle === aisle) })).filter(({ items: found }) => found.length);
}
