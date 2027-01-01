export const units = { g: 'g', kg: 'kg', ml: 'ml', cl: 'cl', l: 'l', piece: 'pièce' };
export type Unit = keyof typeof units;
export type Ingredient = { name: string; quantity: number; unit: Unit };
export type RecipeInput = { name: string; servings: number; durationMin: number | null; sourceUrl: string | null; ingredients: Ingredient[] };
/** What the backend read behind a link. `photo` is a data: URL. */
export type RecipeDraft = { name: string | null; servings: number | null; durationMin: number | null; photo: string | null; ingredients: Ingredient[] };
export type Recipe = RecipeInput & { id: string; photoUrl: string | null };

/** "50 min", "1 h", "1 h 05". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
}

/** "200 g", "1,5 l", "3" (pieces need no unit). */
export function formatQuantity(quantity: number, unit: Unit): string {
  const number = quantity.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  return unit === 'piece' ? number : `${number} ${units[unit]}`;
}

/** Number typed in French or English ("1,5", "1.5"), null if it is not a positive number. */
export function parseQuantity(input: string): number | null {
  const value = input.trim().replace(',', '.');
  return /^\d{1,5}(\.\d{1,3})?$/.test(value) && Number(value) > 0 ? Number(value) : null;
}

/** The link in what was pasted: sharing from TikTok or Instagram often adds words around it. */
export const findLink = (pasted: string): string | null => pasted.match(/https?:\/\/[^\s/]+\.\S+/i)?.[0] ?? null;

/** For searching: "Crème" is found with "creme". Never for deciding that two ingredients are the same. */
export const searchKey = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .trim();

/** Ingredients already used in the household, for suggestions: each name once, with its usual unit. */
export function knownIngredients(recipes: Recipe[]): { name: string; unit: Unit }[] {
  const known = new Map<string, { name: string; units: Partial<Record<Unit, number>>; uses: number }>();
  for (const { name, unit } of recipes.flatMap((recipe) => recipe.ingredients)) {
    const entry = known.get(name.toLowerCase()) ?? { name, units: {}, uses: 0 };
    entry.units[unit] = (entry.units[unit] ?? 0) + 1;
    entry.uses += 1;
    known.set(name.toLowerCase(), entry);
  }
  return [...known.values()]
    .sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name, 'fr'))
    .map(({ name, units: counts }) => ({
      name,
      unit: (Object.entries(counts) as [Unit, number][]).reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0],
    }));
}

/** At most five known names matching what is typed, those starting with it first. */
export function suggestIngredients<T extends { name: string }>(typed: string, known: T[]): T[] {
  const key = searchKey(typed);
  if (!key || known.some(({ name }) => name === typed.trim())) return [];
  const matches = known.filter(({ name }) => searchKey(name).includes(key));
  const starts = (item: T) => (searchKey(item.name).startsWith(key) ? 0 : 1);
  return matches.sort((a, b) => starts(a) - starts(b)).slice(0, 5);
}
