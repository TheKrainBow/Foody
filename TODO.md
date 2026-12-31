# TODO

## Must have

- **Offline mode.** The app must work in shops, where there is often no network. Minimum: open the app, see the current shopping list, tick items, and have the ticks sent when the network is back. It needs a service worker (to open the app), a local copy of the list, a queue of pending changes, and a rule when two people tick at the same time. This is the one exception to "the front stores nothing". To design with step 6 (shopping list), so that its API allows it from the start.

## Later

- Final app icon: the current one (an "F") is a placeholder.
- Google sign-in in the native app (web only for now).
