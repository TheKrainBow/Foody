import { days, weekdayOf } from './schedule.ts';
import type { AwayMeal, Person } from './session';

export type Dish = { recipeId: string; name: string; photoUrl: string | null; memberIds: string[] };
/** `day` is a date as YYYY-MM-DD. No dish: nothing planned, or everyone is out. */
export type Meal = { day: string; slot: AwayMeal['slot']; dishes: Dish[] };
export type Week = { start: string; recipeIds: string[]; meals: Meal[] };

// Dates are plain days: computed in UTC so that no time zone or clock change can shift them.
const months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const parse = (day: string) => new Date(`${day}T00:00:00Z`);

export function addDays(day: string, count: number): string {
  const date = parse(day);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export const mondayOf = (day: string) => addDays(day, 1 - weekdayOf(day));

/** Today on this phone. */
export function today(now = new Date()): string {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

/** "4 au 10 janvier", "28 décembre au 3 janvier". */
export function weekLabel(start: string): string {
  const [first, last] = [parse(start), parse(addDays(start, 6))];
  const month = (date: Date) => months[date.getUTCMonth()];
  return `${first.getUTCDate()}${month(first) === month(last) ? '' : ` ${month(first)}`} au ${last.getUTCDate()} ${month(last)}`;
}

/** "Lundi 4". */
export function dayLabel(day: string): string {
  const name = days[weekdayOf(day) - 1];
  return `${name[0].toUpperCase()}${name.slice(1)} ${parse(day).getUTCDate()}`;
}

/** "Mardi midi". */
export const mealLabel = ({ day, slot }: Pick<Meal, 'day' | 'slot'>) => `${dayLabel(day).split(' ')[0]} ${slot}`;

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0]);

/** Who eats the main dish: "Toute la famille", "Sans Mathieu, autre plat pour Zoé". Nothing to say when living alone. */
export function describeEaters(meal: Meal, members: Person[]): string {
  if (members.length < 2 || !meal.dishes.length) return '';
  const main = meal.dishes[0];
  const names = (keep: (id: string) => boolean) => members.filter(({ id }) => keep(id)).map(({ displayName }) => displayName);
  const eating = new Set(meal.dishes.flatMap(({ memberIds }) => memberIds));
  const absent = names((id) => !eating.has(id));
  const others = names((id) => eating.has(id) && !main.memberIds.includes(id));
  const parts = [absent.length ? `sans ${list(absent)}` : '', others.length ? `autre plat pour ${list(others)}` : ''].filter(Boolean).join(', ');
  return parts ? parts[0].toUpperCase() + parts.slice(1) : 'Toute la famille';
}
