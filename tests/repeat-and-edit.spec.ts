import { expect, test } from '@playwright/test';

const CRON_SECRET = process.env.CRON_SECRET || 'test-cron-secret-value';

test.describe('Repeating Tasks & Task Editing', () => {
  test('creates daily repeat, rolls over to tomorrow, edits with scopes, skips, pauses, deletes, and syncs across devices & offline', async ({
    page,
    browser,
    request,
    baseURL,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const email = `repeat.${unique}@university.edu`;
    const password = 'steady repeat study 2026';

    // 1. Sign up & land on /today
    await page.goto('/signup');
    await page.getByLabel('Name').fill('Repeat Tester');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page).toHaveURL(/\/today$/);

    // 2. Add a daily repeating task via Quick Add
    const origTitle = `Anki Deck ${unique}`;
    await page.getByRole('button', { name: 'Quick Add' }).first().click();
    await page.getByLabel('Task Title').fill(origTitle);
    await page.getByRole('radio', { name: 'Daily' }).click();
    await page.getByRole('button', { name: 'Save task' }).click();

    await expect(page.getByRole('heading', { name: origTitle })).toBeVisible();
    await expect(page.locator(`[aria-label^="Repeats"]`).first()).toBeVisible();

    // 3. Complete today's instance, then trigger midnight rollover for tomorrow -> fresh tomorrow instance appears
    await page.getByRole('button', { name: `Complete "${origTitle}"` }).click();
    await expect(page.getByText('Task done')).toBeVisible();

    const tomorrowIso = new Date(Date.now() + 86_400_000).toISOString();
    const cronRes = await request.post(`${baseURL}/api/cron/carryover`, {
      headers: { Authorization: `Bearer ${CRON_SECRET}` },
      data: { nowIso: tomorrowIso },
    });
    expect(cronRes.status()).toBe(200);

    await page.reload();
    await expect(page.getByRole('button', { name: `Complete "${origTitle}"` })).toBeVisible({
      timeout: 10000,
    });

    // 4. Open EditTaskModal on tomorrow's active instance -> edit "This and future"
    const v2Title = `Anki Deck v2 ${unique}`;
    await page
      .locator('[data-task-id]')
      .filter({ has: page.getByRole('button', { name: `Complete "${origTitle}"` }) })
      .getByRole('heading', { name: origTitle })
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Edit task' })).toBeVisible();
    await dialog.getByLabel('Title').fill(v2Title);
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('heading', { name: 'Edit repeat?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'This and future' }).click();

    await expect(page.getByRole('heading', { name: v2Title })).toBeVisible();
    // Completed history instance from today keeps the original title
    await page.goto('/week');
    await expect(page.getByText(origTitle)).toBeVisible();
    await page.goto('/today');

    // 5. Edit "Just this" on v2 -> reload persists
    const singleTitle = `Anki Solo ${unique}`;
    await page.getByRole('heading', { name: v2Title }).first().click();
    await dialog.getByLabel('Title').fill(singleTitle);
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await dialog.getByRole('button', { name: 'Just this' }).click();
    await expect(page.getByRole('heading', { name: singleTitle })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: singleTitle })).toBeVisible();

    // 6. Pause and Resume rule inside EditTaskModal, then Skip today via row menu
    await page.getByRole('heading', { name: singleTitle }).first().click();
    await dialog.getByRole('button', { name: 'Pause' }).click();
    await expect(dialog.getByText('Rule paused')).toBeVisible();
    await dialog.getByRole('button', { name: 'Resume' }).click();
    await expect(dialog.getByText('Rule active')).toBeVisible();
    await dialog.getByRole('button', { name: 'Close modal' }).click();

    await page.getByRole('button', { name: `Move ${singleTitle} to another quadrant` }).click();
    await page.getByRole('button', { name: 'Skip today' }).click();
    await expect(page.getByRole('heading', { name: singleTitle })).toHaveCount(0);

    // 7. Add a second repeating task and test Delete scope ("All")
    const tempRepeatTitle = `Temp Repeat ${unique}`;
    await page.getByRole('button', { name: 'Quick Add' }).first().click();
    await page.getByLabel('Task Title').fill(tempRepeatTitle);
    await page.getByRole('radio', { name: 'Daily' }).click();
    await page.getByRole('button', { name: 'Save task' }).click();
    await expect(page.getByRole('heading', { name: tempRepeatTitle })).toBeVisible();

    await page.getByRole('heading', { name: tempRepeatTitle }).first().click();
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(dialog.getByRole('heading', { name: 'Delete repeat?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'All' }).click();
    await expect(page.getByRole('heading', { name: tempRepeatTitle })).toHaveCount(0);

    // 8. Two-context sync + Offline edit sync
    const plainTitle = `Edit Sync Task ${unique}`;
    await page.getByLabel('Global quick-add bar').fill(plainTitle);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { name: plainTitle })).toBeVisible();

    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const device2 = await ctx2.newPage();
    await device2.goto('/login');
    await device2.getByLabel('Email').fill(email);
    await device2.getByLabel('Password', { exact: true }).fill(password);
    await device2.getByRole('button', { name: 'Log in' }).click();
    await expect(device2).toHaveURL(/\/today$/);

    const syncedTitle = `Synced Edit ${unique}`;
    await device2.getByRole('heading', { name: plainTitle }).first().click();
    await device2.getByRole('dialog').getByLabel('Title').fill(syncedTitle);
    await device2.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
    await expect(device2.getByRole('heading', { name: syncedTitle })).toBeVisible();
    await ctx2.close();

    // Device 1 focuses -> receives Device 2 edit without reload
    await page.evaluate(() => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByRole('heading', { name: syncedTitle })).toBeVisible({ timeout: 10000 });

    // Offline edit then reconnect -> zero duplicates
    const offlineEditedTitle = `Offline Edited ${unique}`;
    const ctx1 = page.context();
    await ctx1.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await page.getByRole('heading', { name: syncedTitle }).first().click();
    await dialog.getByLabel('Title').fill(offlineEditedTitle);
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { name: offlineEditedTitle })).toBeVisible();

    await ctx1.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await page.waitForTimeout(500);
    await page.reload();
    await expect(page.getByRole('heading', { name: offlineEditedTitle })).toHaveCount(1);

    // Check zero horizontal overflow at current viewport width
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasOverflow).toBe(false);
    expect(errors).toEqual([]);
  });
});
