# Architecture

React 18, Vite, Dexie (IndexedDB), Zustand, one stylesheet (`src/styles.css`). No backend.

| Where | What |
|---|---|
| `src/App.jsx` | Four routes and the tab bar |
| `src/pages/` | Today, Gym, Progress, Settings |
| `src/store/` | `settingsStore` (goals, backup state), `sessionStore` (live workout), `toastStore` |
| `src/utils/progress.js` | All the judgement: trend, rate, real burn, weekly summary, the daily `checkIn` line |
| `src/utils/daily.js` | Saving weight, steps and calories |
| `src/utils/workouts.js`, `sets.js`, `workoutSession.js` | Saving, editing, deleting and restoring workouts |
| `src/utils/backup.js`, `dataActions.js`, `hooks/useBackup.js` | Backup, restore, weekly auto-backup, wipe detection |
| `src/utils/catalogue.js`, `catalogueDb.js` | The exercise list, and repairing it after old backups |
| `src/utils/appLinks.js` | Opening OHealth and MyFitnessPal |

## Data

The database is `OpusDB`, at version 9, shared with OPUS v1 to v3.

- In use: `exercises`, `workouts`, `sets`, `templates`, `templateExercises` (read and delete only), `bodyStats` (weight), `dailyLogs` (steps, and the unindexed `calories`).
- Left over from v3, no longer written, kept and still backed up: `prs`, `energyLogs`, `sleepLogs`, `exerciseNotes`, `achievements`, `questClaims`, `userProfile`. `photos` and `notifications` are kept on the device but are not in backups.

localStorage: `opus_prefs` (settings; unknown older keys are preserved), `opus_active_workout` (live session), and `opus_stale_workout` (read once, from v3).

## Other apps

A web page cannot read Health Connect, OHealth or MyFitnessPal. OHealth can pass steps to MyFitnessPal through Health Connect; OPUS takes the two totals by hand and links to both apps.
