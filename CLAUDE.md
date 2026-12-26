# CLAUDE.md

OPUS is a small offline web app (PWA) for losing weight: weight, steps, calories, gym.
Live: https://shubanms.github.io/opus/ . See `docs/ARCHITECTURE.md` for the code map and `docs/STATE.md` for status.

## The rule that matters most
**Keep it bare minimum.** The user asked (2026-12-26) for no extra features and no pizzazz. No gamification, animation, sound or decoration. Do not add a feature, setting or dependency that was not asked for.
It works beside OHealth (steps) and MyFitnessPal (food); do not rebuild what they do.

## Engineering
- Local only: no backend, accounts or tracking. Web only: no native code.
- Weights are stored in kg and converted for display (`utils/units.js`).
- Never edit a shipped `db.version(n)`; add a new one. Never drop old tables: they hold the user's history.
- Never weaken backup, restore or the missing-data alert.
- Anything that can be added can be edited and deleted, with Undo on deletes.
- Pure logic goes in `src/utils/` with a test beside it. Flows go in `tests/e2e/`.
- The check-in must never push someone to eat less when they already eat very little or lose too fast.

## Shipping
- `npm run lint`, `npm test`, `npm run build`, `npm run test:e2e` must pass.
- Work on a branch, one PR per change, squash-merged to `main`, which deploys.
- Commits: author shubanms, co-author Claude. Never put a model identifier in the repo.
- Android first: big tap targets, readable at 320 px wide.
- Update `docs/` when the data or structure changes.
