# CLAUDE.md

## Project
`Foody` is a mobile app that helps a household prepare the week's meals: pick recipes, get a lunch and dinner menu, then an automatically computed shopping list. It serves a single household first; publishing on the App Store and Google Play is possible later. The UI is in French, and so are exchanges with Mathieu.

**Stack**: React Native with Expo, TypeScript. Data stored on the phone, no account, no application server.

**Status**: no code yet, only the mockups. Next: step 1 of the development order.

User flow:
1. Add a recipe from a link (web, TikTok, Instagram) or by hand, with its ingredients and the number of people it serves.
2. Each week, tick the wanted recipes in the whole collection.
3. The app makes a first distribution, lunch and dinner, Monday to Sunday.
4. Easily adjust a dish, for everyone or for one person.
5. Validate to get the week's shopping list.

## Architecture
- `docs/mockups/foody-dossier-dev/SPEC.md` (French): colours, fonts, dimensions, role of each screen. Read it before coding.
- `docs/mockups/foody-dossier-dev/ecrans/{clair,sombre}/`: the 11 screens in light and dark. Open a screen's image before building it. This is the visual reference; no need to go through Figma.
- `docs/mockups/foody-dossier-dev/photos/`: sample photos for the demo data, with credits.

Decided:
- Four areas: Semaine and Courses (main), Recettes and Foyer (less used).
- Three tabs: Semaine, Courses, Recettes. Foyer opens from the initials at the top of Semaine.
- Every recipe has a photo. The menu must be understandable at a glance.

Suggested data model:
```ts
type Unit = 'g' | 'kg' | 'ml' | 'cl' | 'l' | 'piece';
type Slot = 'midi' | 'soir';

type Ingredient = { name: string; quantity: number; unit: Unit; aisle?: string };
type Recipe = {
  id: string; name: string; photoUri?: string; sourceUrl?: string;
  durationMin?: number; servings: number; ingredients: Ingredient[];
};
type Member = {
  id: string; name: string;
  away: { weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7; slot: Slot }[]; // 1 = Monday, repeated every week
};
type Meal = {
  date: string; slot: Slot; // date as YYYY-MM-DD
  dishes: { recipeId: string; memberIds: string[] }[]; // an absent member is in no dish
};
type WeekPlan = { weekStart: string; selectedRecipeIds: string[]; meals: Meal[]; validated: boolean };
```
The shopping list is computed from `WeekPlan`. Only ticked items and items added by hand are stored separately.

## Business rules
- Quantity to buy = recipe quantity × eaters of the dish / servings of the recipe.
- Identical ingredients are summed over the whole week.
- An absent person is not counted. Their schedule repeats every week (e.g. "Mathieu eats out on Tuesday lunch").
- Changing a meal in Semaine only changes that week, never the usual schedule.
- One meal can hold several dishes, each with its own eaters.

### Defaults not validated by Mathieu yet
Apply them, keep them easy to change, and mention them when you run into them.
- Too few recipes ticked: complete with other recipes of the collection.
- Compatible units are converted before summing (g and kg; ml, cl and l). Otherwise, two separate lines.
- Pieces are rounded up, once, on the week's total.
- One person counts as one full share, adult or child.
- Light and dark themes follow the phone's setting.
- TypeScript, and data stored on the phone, without account or application server.

## Development order
1. Expo project, themes, fonts, three tabs, Semaine screen with sample data.
2. Data model, local storage, shopping computation and its tests.
3. Recipes: list, detail, manual entry.
4. Foyer: members and schedule.
5. Choosing recipes, automatic distribution, changing a meal.
6. Shopping list.
7. Import from a web link, then TikTok and Instagram.

At the end of each step, show the result to Mathieu and wait for feedback before going on.

## Links
- Depends on: nothing.
- Used by: nothing.
- Deployed: not deployed yet. Planned for testing on a phone, like Tania (`~/Code/Tania`): Expo web build added to the home screen (manifest, icons, standalone display), served by nginx in Docker at `https://foody.maagosti.fr`, host port **8051** (8047 to 8050 are taken by Plan-it, TDAH, Tania and portfolio). The host reverse proxy must point there.
- Figma (source of the mockups): https://www.figma.com/design/jEmZ2IgzoRbMCjroQuHQLR

## Commands
None yet: the Expo project is created in step 1. Fill this section then.

## Gotchas
- The app is tested as a web app: every feature and library must work on web as well as on native, including local storage.
- In a browser, other sites' pages are blocked by CORS: importing a recipe from a link (step 7) needs a small server-side fetch for the web version.
- What can be retrieved from a TikTok or Instagram link is unverified: test it before committing to a solution.
- Web link import: look for structured recipe data first (schema.org `Recipe`). A failed import must never block adding a recipe; the "Vérifier la recette" screen always allows completing by hand.
- Not in the mockups, to settle with Mathieu when reached: preparation steps, entering a recipe's duration (screen 11), how an ingredient gets its aisle, which meal "Ajouter à ma semaine" (screen 06) targets, what happens to ticked items when a validated week changes.

## Conventions
- Install packages with `npx expo install` and follow the documentation of the installed Expo version.
- Keep computation (shopping, distribution) separate from the UI, as pure tested functions.
- Use colours by role, never hard-coded in a screen.
- Touch targets of at least 44 points; text stays readable when the phone's font size is enlarged.
- Out of scope for the first version: accounts, fridge management, calories.

## Tests
Cases to cover:

| Situation | Expected result |
|---|---|
| 300 g of flour for 6, 2 eaters | 100 g |
| 200 g and 100 g of flour in two dishes | one line of 300 g |
| 4 members, Mathieu absent, another dish for Zoé | 2 shares of the main dish, 1 of the other |
| Dish with no eater | nothing in the list |
