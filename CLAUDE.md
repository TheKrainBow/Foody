# CLAUDE.md

## Project
`Foody` is a mobile app that helps a household prepare the week's meals: pick recipes, get a lunch and dinner menu, then an automatically computed shopping list. It serves a single household first; publishing on the App Store and Google Play is possible later. The UI is in French, and so are exchanges with Mathieu.

**Stack**: front in React Native with Expo and TypeScript, used as a web app for now. Backend in Python (FastAPI, SQLAlchemy, Alembic) with PostgreSQL 16, same as TDAH. nginx, Docker Compose.

**Status**: the seven steps of the development order are done. What is left is in `TODO.md`.

User flow:
1. Add a recipe from a link (web, TikTok, Instagram) or by hand, with its ingredients and the number of people it serves.
2. Each week, tick the wanted recipes in the whole collection.
3. The app makes a first distribution, lunch and dinner, Monday to Sunday.
4. Easily adjust a dish, for everyone or for one person.
5. Validate to get the week's shopping list.

## Architecture
- `front/`: Expo app. `src/app/` routes (expo-router), `src/theme.ts` colours by role and text styles, `src/ui.tsx` shared components, `src/api.ts` calls and French error messages, `src/session.tsx` signed-in user and household, `src/recipes.ts` recipe types, formats and ingredient suggestions (tested), `src/schedule.ts` usual week (tested), `src/week.ts` planned weeks: dates and labels (tested), `src/shopping.ts` shopping list: changes, aisles, rows (tested), `src/shoppingStore.ts` its local copy and the changes waiting for the network, `src/storage.ts` what the phone keeps, `src/useLoad.ts` loads a screen's data when it is shown, `public/` index.html, manifest, icons, `sw.js` (opens the app offline; its file list is filled by `deploy/nginx/Dockerfile`).
- `backend/`: FastAPI. `app/auth.py` sign-in and sessions, `app/household.py` household and invitations, `app/planit.py` Planit's internal API, `app/recipes.py` recipes and their photos, `app/weeks.py` planned weeks, `app/planning.py` distribution (pure), `app/shopping.py` shopping computation (pure), `app/courses.py` shopping list API, `app/aisles.py` aisle guessed from a name (pure), `app/fetching.py` download from public servers only, `app/importing.py` recipe read in a page (pure), `app/db.py` tables, `alembic/versions/` migrations, `tests/`.
- `deploy/nginx/`: image serving the web build and proxying `/api`; limits sign-in attempts and imports per IP.
- `docs/mockups/foody-dossier-dev/SPEC.md` (French): colours, fonts, dimensions, role of each screen. Read it before coding.
- `docs/mockups/foody-dossier-dev/ecrans/{clair,sombre}/`: the 11 screens in light and dark. Open a screen's image before building it. This is the visual reference; no need to go through Figma.
- `docs/mockups/foody-dossier-dev/photos/`: sample photos for the demo data, with credits.

Decided:
- Four areas: Semaine and Courses (main), Recettes and Foyer (less used).
- Three tabs: Semaine, Courses, Recettes. Foyer opens from the initials at the top of Semaine.
- Every recipe has a photo. The menu must be understandable at a glance.

Front and backend (decided by Mathieu):
- All data lives in the backend. The front displays what the API returns. One exception, the offline mode: the phone keeps the last session (user and household) and the shopping lists, in `localStorage`, erased on sign-out.
- Main flow: Expo front → nginx → `/api/v1` (FastAPI) → PostgreSQL. nginx serves the web build and the API on the same origin.
- Business computation (shopping list, distribution) runs in the backend.

Sign-in uses Planit accounts, as in TDAH. Reference code: `~/Code/TDAH/backend/app/planit_accounts.py` and `routers/auth.py`.
- Foody's backend forwards register, login and Google sign-in to Planit's internal API (`/internal/v1`, header `X-Internal-Key`), then issues its own session. It never stores a password.
- Google: `front/src/google.web.ts` gets an ID token from Planit's Firebase project (`planit-1981c`), Planit checks it. `foody.maagosti.fr` must be in that project's authorized domains.
- It keeps a local copy of each user, with the same id as in Planit. Profile and friends are managed in Planit.
- Session: random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie, 90 days, extended at each opening; only its hash is in the `sessions` table.
- An account is mandatory: every household member is a Planit user (decided by Mathieu, for now). A member invites one of their Planit friends, who accepts in Foody (decided). Screen 09 ("Nouveau membre", first name only) is replaced by the friends list. Any member can edit the usual week of the others and remove them (decided). One household per user; the last member to leave deletes it with its data. No notification: the guest sees the invitation when opening Foody.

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
  id: string; name: string; userId: string; // Planit account
  away: { weekday: 1 | 2 | 3 | 4 | 5 | 6 | 7; slot: Slot }[]; // 1 = Monday, repeated every week
};
type Meal = {
  date: string; slot: Slot; // date as YYYY-MM-DD
  dishes: { recipeId: string; memberIds: string[] }[]; // an absent member is in no dish
};
type WeekPlan = { weekStart: string; selectedRecipeIds: string[]; meals: Meal[]; validated: boolean };
```
The shopping list is computed from `WeekPlan`. Only what is ticked (`taken`), items added by hand (`extras`) and corrected aisles (`aisle_choices`) are stored.

## Business rules
- Quantity to buy = recipe quantity × eaters of the dish / servings of the recipe.
- Identical ingredients are summed over the whole week.
- An absent person is not counted. Their schedule repeats every week (e.g. "Mathieu eats out on Tuesday lunch").
- Changing a meal in Semaine only changes that week, never the usual schedule.
- One meal can hold several dishes, each with its own eaters.
- Distribution (decided): the ticked recipes alternate, never completed with others; the app warns under 4 ticked. A meal where everyone is out stays empty.
- Distributing again asks for confirmation. It replaces the meals from today on; past days are kept.
- "Ajouter à ma semaine" (decided) asks for a day and midi or soir, and replaces the dish of everyone.
- The shopping list always follows the week (decided): no frozen list, "Valider et faire la liste" only opens it.
- A tick remembers the quantity taken (decided). The item stays ticked while it covers what is needed; otherwise it is unticked and shows what is already taken.
- Aisles (decided): guessed from the ingredient's name, else "Autres". A correction is kept for the household, by ingredient name.
- Offline, changes wait on the phone and are sent when the network is back. For one item, the last change received wins (default, not validated by Mathieu).
- Changing a usual week does not alter weeks already planned. "Today" is the date in Europe/Paris.
- A recipe planned today or later cannot be deleted. Deleting it removes it from past weeks.

### Defaults not validated by Mathieu yet
Apply them, keep them easy to change, and mention them when you run into them.
- Compatible units are converted before summing (g and kg; ml, cl and l). Otherwise, two separate lines.
- Pieces are rounded up, once, on the week's total.
- One person counts as one full share, adult or child.
- Light and dark themes follow the phone's setting.

## Development order
1. Skeleton, live on foody.maagosti.fr: Docker Compose, backend with Planit sign-in, Expo web front with themes, fonts, three tabs, Semaine screen with sample data.
2. Data model and migrations, household and invitations, shopping computation and its tests, daily database backups.
3. Recipes: list, detail, manual entry.
4. Foyer: members and schedule.
5. Choosing recipes, automatic distribution, changing a meal.
6. Shopping list, offline mode.
7. Import from a web link, then TikTok and Instagram.

At the end of each step, show the result to Mathieu and wait for feedback before going on.

## Links
- Depends on: Planit's backend (`~/Code/Plan-it`, `backend/app/routers/internal.py`) for accounts, reached at `http://host.docker.internal:8000`. Planit is in production: do not change it for Foody without asking.
- Used by: nothing.
- Deployed: on this server with `make up`, used on a phone like Tania (web app added to the home screen), at `https://foody.maagosti.fr`, host port **8051** (8047 to 8050 are taken by Plan-it, TDAH, Tania and portfolio). The host reverse proxy points there.
- Figma (source of the mockups): https://www.figma.com/design/jEmZ2IgzoRbMCjroQuHQLR

## Commands
- Run and deploy: `make up` (builds and restarts **the live app**), `make down`, `make logs`
- Tests: `make test` (backend, isolated database)
- Front type check and tests: `make check` (needs Node 26 through nvm and `npm ci` in `front/`)
- Migrations: applied by `make up`; new one: add a file to `backend/alembic/versions/`. The tests check that models and migrations agree.

## Gotchas
- Ingredients are summed when their names match, regardless of case and spaces only: "Oignon" and "Oignons" make two lines ("pâte" and "pâtes" must). The recipe form suggests existing names to avoid it.
- Backups: `backups/postgres/`, one dump a day, 14 days, on the same disk as the database.
- The app is used as a web app: every library must work on web as well as on native.
- `PLANIT_INTERNAL_API_KEY` goes in Foody's `.env` (gitignored), put there by Mathieu. Never commit or print it.
- Offline, only Courses works, for the weeks already opened on that phone. The app must have been opened online once before.
- Never `docker compose down -v`: it deletes the database.
- The session cookie is `Secure`: test through `https://foody.maagosti.fr`, or `localhost` in Chrome.
- Recipe links are downloaded by the backend: the URL comes from the user, so always go through `app/fetching.py` (refuses private addresses, limits size and time).
- Import reads schema.org `Recipe` data, else the caption of a TikTok or Instagram post (not the video). Instagram gives it only to clients that do not pretend to be a browser: keep the `Foody/1.0` User-Agent. Both can change without notice.
- A failed import must never block adding a recipe: the API answers with an empty draft, and the form opens.
- Imported spoons and cups become millilitres (15, 5 and 250): there is no such unit in Foody.
- Decided by Mathieu for recipes: no preparation steps in the app, they are read on the recipe's web page (`sourceUrl`); ingredients without a quantity (salt, pepper) are not entered; ingredient names already used are suggested while typing.
- Recipe photos are stored in the database (`photos`), resized to 1200 px, so the dumps include them.
- Profile photos: `avatarUrl` from Planit (hosted by Planit or Google), copied to `users.avatar_url` when the user opens Foody or is invited.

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
