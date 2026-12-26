import { devices, expect, test as base } from '@playwright/test';

// Any console error fails the test it happened in.
const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(e.message));
    await use(page);
    expect(errors).toEqual([]);
  },
});
test.use({ ...devices['Pixel 7'] });

const tab = (page, name) => page.getByRole('navigation').getByRole('link', { name }).click();

/** Read or write the database directly, as an older version would have left it. */
const inDb = (page, fn, arg) =>
  page.evaluate(
    ([body, a]) => new Promise((resolve, reject) => {
      const open = indexedDB.open('OpusDB');
      open.onsuccess = () => {
        const tx = open.result.transaction([...open.result.objectStoreNames], 'readwrite');
        let out;
        // biome-ignore lint: test helper
        new Function('tx', 'arg', 'done', `(${body})(tx, arg, done)`)(tx, a, (v) => { out = v; });
        tx.oncomplete = () => { open.result.close(); resolve(out); };
        tx.onerror = () => reject(tx.error);
      };
    }),
    [fn.toString(), arg]
  );

test('daily check-in saves, survives a reload, and can be corrected', async ({ page }) => {
  await page.goto('./');
  await page.getByLabel('Weight').fill('82.4');
  await page.getByLabel('Steps').fill('9,120');
  await page.getByLabel('Calories').fill('1850');
  await page.getByLabel('Calories').blur();
  await expect(page.getByText('Goal reached')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Weight')).toHaveValue('82.4');
  await expect(page.getByLabel('Steps')).toHaveValue('9120');
  await expect(page.getByLabel('Calories')).toHaveValue('1850');

  await page.getByLabel('Weight').fill('824');
  await page.getByLabel('Weight').blur();
  await expect(page.getByText('does not look like a body weight')).toBeVisible();
  await page.getByLabel('Steps').fill('');
  await page.getByLabel('Steps').blur();
  await expect(page.getByText('Goal 8,000')).toBeVisible();

  await page.getByRole('button', { name: 'Previous day' }).click();
  await expect(page.getByRole('heading', { name: 'Yesterday' })).toBeVisible();
  await expect(page.getByLabel('Calories')).toHaveValue('');
});

test('a workout: log, reload, finish, repeat, edit, delete, undo', async ({ page }) => {
  await page.goto('gym');
  await page.getByRole('button', { name: 'Start empty workout' }).click();
  await page.getByLabel('Workout name').fill('Push day');
  await page.getByLabel('Search exercises').fill('bench');
  await page.getByRole('button', { name: 'Bench Press', exact: true }).click();
  await page.getByLabel('Bench Press kg').fill('60');
  await page.getByRole('button', { name: 'Log' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter whole reps');
  await page.getByLabel('Bench Press reps').fill('8');
  await page.getByRole('button', { name: 'Log' }).click();
  await page.getByRole('button', { name: 'Log' }).click();
  await expect(page.getByText('60 kg × 8')).toHaveCount(2);
  await page.reload();
  await expect(page.getByText('60 kg × 8')).toHaveCount(2);
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByLabel('Search exercises').fill('walking');
  await page.getByRole('button', { name: 'Walking', exact: true }).click();
  await page.getByLabel('Walking min').fill('30');
  await page.getByRole('button', { name: 'Log' }).last().click();
  await expect(page.getByText('30 min')).toBeVisible();
  // Undo puts the exercise back with its sets, without touching the others.
  await page.getByRole('button', { name: 'Remove Bench Press' }).click();
  await expect(page.getByText('60 kg × 8')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('60 kg × 8')).toHaveCount(2);
  await expect(page.getByText('30 min')).toBeVisible();
  await page.getByRole('button', { name: 'Finish workout' }).click();

  await page.getByRole('button', { name: /Push day/ }).click();
  await expect(page.getByText('Last time: 60 kg × 8, 60 kg × 8')).toBeVisible();
  await expect(page.getByLabel('Bench Press kg')).toHaveValue('60');
  await page.getByRole('button', { name: 'Discard' }).click();

  await page.locator('summary', { hasText: 'Push day' }).click();
  await page.getByRole('button', { name: /Edit Bench Press set 2/ }).click();
  await page.getByLabel('Edit Bench Press reps').fill('9');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('60 kg × 9')).toBeVisible();
  await page.getByRole('button', { name: 'Delete workout' }).click();
  await expect(page.locator('summary', { hasText: 'Push day' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('summary', { hasText: 'Push day' })).toContainText('3 sets');

  await tab(page, 'Today');
  await expect(page.getByText('Gym 1 of 3')).toBeVisible();
});

test('a custom exercise can be created, renamed and deleted', async ({ page }) => {
  await page.goto('gym');
  await page.getByRole('button', { name: 'Start empty workout' }).click();
  await page.getByLabel('Search exercises').fill('Sled Push');
  await page.getByRole('button', { name: /Create/ }).click();
  await page.getByRole('button', { name: 'Remove Sled Push' }).click();
  await page.getByRole('button', { name: 'Add exercise' }).click();
  await page.getByLabel('Search exercises').fill('Sled');
  page.once('dialog', (d) => d.accept('Sled Pull'));
  await page.getByRole('button', { name: 'Rename Sled Push' }).click();
  await page.getByRole('button', { name: 'Delete Sled Pull' }).click();
  await expect(page.getByRole('button', { name: 'Sled Pull', exact: true })).toHaveCount(0);
});

test('data from the old app carries over, and progress adds up', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByLabel('Weight')).toBeVisible();
  await page.evaluate(() => localStorage.setItem('opus_prefs', JSON.stringify({ unit: 'kg', stepGoal: 7000, ironSpent: 40, onboarded: true })));
  await inDb(page, (tx) => {
    const key = (n) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    for (let i = 1; i <= 27; i += 1) {
      tx.objectStore('bodyStats').add({ date: key(i), weight: 80 + i * 0.1 });
      tx.objectStore('dailyLogs').add({ date: key(i), steps: 8000, water: 5, calories: 2000 });
    }
    tx.objectStore('workouts').add({ id: 1, date: key(3), name: 'Old Legs', totalSets: 1, duration: 1800, createdAt: 1, xpEarned: 90 });
    tx.objectStore('sets').add({ workoutId: 1, exerciseId: 3, setNumber: 1, weight: 100, reps: 5, rpe: 8 });
    tx.objectStore('templates').add({ id: 1, name: 'Old Routine' });
    tx.objectStore('templateExercises').add({ templateId: 1, exerciseId: 3, orderIndex: 0 });
  });
  await page.reload();
  await tab(page, 'Progress');
  await expect(page.getByRole('img', { name: /Weight trend/ })).toBeVisible();
  await expect(page.getByText('-0.7 kg')).toBeVisible();
  await expect(page.getByText('2,750 kcal')).toBeVisible();

  await tab(page, 'Gym');
  await expect(page.locator('summary', { hasText: 'Old Legs' })).toBeVisible();
  await page.getByText('Saved routines (1)').click();
  await page.getByRole('button', { name: 'Old Routine', exact: true }).click();
  await expect(page.getByText('Last time: 100 kg × 5')).toBeVisible();
  await page.getByRole('button', { name: 'Discard' }).click();

  await tab(page, 'Settings');
  await expect(page.getByLabel('Steps a day')).toHaveValue('7000');
  await page.getByLabel('Calories a day').fill('1900');
  await page.getByLabel('Calories a day').blur();
  const prefs = await page.evaluate(() => JSON.parse(localStorage.getItem('opus_prefs')));
  expect(prefs).toMatchObject({ calorieGoal: 1900, ironSpent: 40 });
});

test('backup, wipe, alert, restore', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByLabel('Weight')).toBeVisible();
  await inDb(page, (tx) => {
    tx.objectStore('workouts').add({ id: 1, date: '2026-01-05', name: 'Kept', totalSets: 1, createdAt: 1 });
    tx.objectStore('sets').add({ workoutId: 1, exerciseId: 3, setNumber: 1, weight: 100, reps: 5 });
    tx.objectStore('dailyLogs').add({ date: '2026-01-05', calories: 1777 });
  });
  await page.evaluate(() => localStorage.setItem('opus_prefs', JSON.stringify({ autoBackup: false })));
  await page.reload();
  await tab(page, 'Settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up now' }).click();
  const chunks = [];
  for await (const c of await (await download).createReadStream()) chunks.push(c);

  await inDb(page, (tx) => { for (const s of ['workouts', 'sets', 'dailyLogs']) tx.objectStore(s).clear(); });
  await page.goto('./');
  await expect(page.getByText('Your workouts are missing')).toBeVisible();
  await page.getByRole('link', { name: 'Restore a backup' }).click();
  const input = page.locator('input[type=file]');
  await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"other":1}') });
  await expect(page.getByText("isn't an OPUS backup")).toBeVisible();
  await input.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.concat(chunks) });
  await expect(page.getByText('1 workout · 1 set')).toBeVisible();
  await page.getByRole('button', { name: 'Replace and restore' }).click();
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByText('Your workouts are missing')).toHaveCount(0);
  const calories = await inDb(page, (tx, _a, done) => {
    tx.objectStore('dailyLogs').getAll().onsuccess = (e) => done(e.target.result[0].calories);
  });
  expect(calories).toBe(1777);
});

test('old links land somewhere useful', async ({ page }) => {
  // One page load, then client-side: vite preview serves index.html for all.
  await page.goto('workout?start=today');
  await expect(page.getByRole('heading', { name: 'Gym' })).toBeVisible();
  await page.goto('achievements');
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
});
