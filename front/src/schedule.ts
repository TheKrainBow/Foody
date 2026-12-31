import type { AwayMeal } from './session';

export const days = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
export const slots = ['midi', 'soir'] as const;

/** 1 = Monday, for a date as YYYY-MM-DD. */
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;

export const isAway = (away: AwayMeal[], weekday: number, slot: AwayMeal['slot']) => away.some((meal) => meal.weekday === weekday && meal.slot === slot);

export const toggleAway = (away: AwayMeal[], weekday: number, slot: AwayMeal['slot']): AwayMeal[] =>
  isAway(away, weekday, slot) ? away.filter((meal) => meal.weekday !== weekday || meal.slot !== slot) : [...away, { weekday, slot }];

/** "Mange dehors le mardi midi". Past two meals, their number: the detail is in the week strip. */
export function describeAway(away: AwayMeal[]): string {
  if (!away.length) return 'Prend tous ses repas à la maison';
  if (away.length > 2) return `Mange dehors ${away.length} repas par semaine`;
  return `Mange dehors ${away.map(({ weekday, slot }) => `le ${days[weekday - 1]} ${slot}`).join(' et ')}`;
}
