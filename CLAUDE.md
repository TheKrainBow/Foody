# CLAUDE.md

## Project
`Foody` is a mobile app that helps a household prepare the week's meals: pick recipes, get a lunch and dinner menu, then an automatically computed shopping list. It serves a single household first; publishing on the App Store and Google Play is possible later. The UI is in French, and so are exchanges with Mathieu.

**Stack**: front in React Native with Expo and TypeScript, used as a web app for now. Backend in Python (FastAPI, SQLAlchemy, Alembic) with PostgreSQL 16, same as TDAH. nginx, Docker Compose.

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

Front and backend (decided by Mathieu):
- All data lives in the backend. The front stores nothing (no localStorage, no IndexedDB, no offline cache): it displays what the API returns.
- Main flow: Expo front → nginx → `/api/v1` (FastAPI) → PostgreSQL. nginx serves the web build and the API on the same origin.
- Business computation (shopping list, distribution) runs in the backend.

Sign-in uses Planit accounts, as in TDAH. Reference code: `~/Code/TDAH/backend/app/planit_accounts.py` and `routers/auth.py`.
- Foody's backend forwards register and login to Planit's internal API (`/internal/v1`, header `X-Internal-Key`), then issues its own session. It never stores a password.
- It keeps a local copy of each user, with the same id as in Planit. Profile and friends are managed in Planit.
- Web session (proposed): `HttpOnly`, `Secure`, `SameSite` cookie set by the backend, so the front has no token to store.
- Household members are not all users (children have no account): `Member` has an optional link to a user (proposed).

Suggested data model, as seen by the front (the tables follow it, attached to a household):
```ts
type Unit = 'g' | 'kg' | 'ml' | 'cl' | 'l' | 'piece';
type Slot = 'midi' | 'soir';

type Ingredient = { name: string; quantity: number; unit: Unit; aisle?: string };
type Recipe = {
  id: string; name: string; photoUri?: string; sourceUrl?: string;
  durationMin?: number; servings: number; ingredients: Ingredient[];
};
type Member = {
  id: string; name: string; userId?: string; // Planit account, if any
  away: { weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7; slot: Slot }[]; // 1 = Monday, repeated every week
};
type Meal = {
  date: string; slot: Slot; // date as YYYY-MM-DD
  dishes: { recipeId: string; memberIds: string[] }[]; // an absent member is in no dish
};
type WeekPlan = { weekStart: string; selectedRecipeIds: string[]; meals: Meal[]; validated: boolean };
```
The shopping list is computed from `WeekPlan`. Only ticked items and items added by hand are stored separately, in the database.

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

## Development order
1. Skeleton, live on foody.maagosti.fr: Docker Compose, backend with Planit sign-in, Expo web front with themes, fonts, three tabs, Semaine screen with sample data.
2. Data model and migrations, household, shopping computation and its tests.
3. Recipes: list, detail, manual entry.
4. Foyer: members and schedule.
5. Choosing recipes, automatic distribution, changing a meal.
6. Shopping list.
7. Import from a web link, then TikTok and Instagram.

At the end of each step, show the result to Mathieu and wait for feedback before going on.

## Links
- Depends on: Planit's backend (`~/Code/Plan-it`, `backend/app/routers/internal.py`) for accounts, reached at `http://host.docker.internal:8000`. Planit is in production: do not change it for Foody without asking.
- Used by: nothing.
- Deployed: not deployed yet. Planned for testing on a phone, like Tania (`~/Code/Tania`): Expo web build added to the home screen (manifest, icons, standalone display), served by nginx in Docker at `https://foody.maagosti.fr`, host port **8051** (8047 to 8050 are taken by Plan-it, TDAH, Tania and portfolio). The host reverse proxy must point there.
- Figma (source of the mockups): https://www.figma.com/design/jEmZ2IgzoRbMCjroQuHQLR

## Commands
None yet: the Expo project is created in step 1. Fill this section then.

## Gotchas
- The app is used as a web app: every library must work on web as well as on native.
- `PLANIT_INTERNAL_API_KEY` goes in Foody's `.env` (gitignored), put there by Mathieu. Never commit or print it.
- No offline cache: without network, the shopping list does not open.
- Recipe links are fetched by the backend (step 7): the URL comes from the user, so refuse private and internal addresses (SSRF), limit size and time.
- What can be retrieved from a TikTok or Instagram link is unverified: test it before committing to a solution.
- Web link import: look for structured recipe data first (schema.org `Recipe`). A failed import must never block adding a recipe; the "Vérifier la recette" screen always allows completing by hand.
- Not in the mockups, to settle with Mathieu when reached: sign-in screen, creating or joining a household, preparation steps, entering a recipe's duration (screen 11), how an ingredient gets its aisle, which meal "Ajouter à ma semaine" (screen 06) targets, what happens to ticked items when a validated week changes.

## Ecosystem
`planit`: Plan-it (account provider) and TDAH (chores), which uses the same sign-in. Foody only talks to Plan-it.

## Conventions
- Install packages with `npx expo install` and follow the documentation of the installed Expo version.
- Keep computation (shopping, distribution) separate from the UI, as pure tested functions.
- Use colours by role, never hard-coded in a screen.
- Touch targets of at least 44 points; text stays readable when the phone's font size is enlarged.
- Out of scope for the first version: fridge management, calories.

## Tests
Cases to cover:

| Situation | Expected result |
|---|---|
| 300 g of flour for 6, 2 eaters | 100 g |
| 200 g and 100 g of flour in two dishes | one line of 300 g |
| 4 members, Mathieu absent, another dish for Zoé | 2 shares of the main dish, 1 of the other |
| Dish with no eater | nothing in the list |
