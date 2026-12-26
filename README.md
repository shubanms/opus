# OPUS

A simple daily check-in for losing weight: weight, steps, calories, gym. Free, offline, no account.
Live at https://shubanms.github.io/opus/

- **Today**: three numbers, the week at a glance, and one line on how it is going.
- **Gym**: log a workout, or repeat an earlier one with last time's numbers filled in.
- **Progress**: weight trend, weekly rate, and the calories you really burn.
- **Settings**: goals, connecting OHealth and MyFitnessPal, backups.

All data stays on the device. Keep a backup: clearing the browser's data deletes it.

    npm install
    npm run dev        # develop
    npm run lint && npm test && npm run build
    npm run test:e2e   # needs a build first
