import { expect, test } from '@playwright/test';

test.describe('Cloud Sync, Empty Onboarding & Strict Two-User Isolation', () => {
  test('new signup starts empty, syncs across 3 devices (desktop/tablet/mobile), flushes offline queue once without duplicates, isolates two users on same browser, and deletes account cleanly', async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const emailA = `cloud.a.${unique}@university.edu`;
    const passA = 'strong cloud password a 2026';
    const emailB = `cloud.b.${unique}@university.edu`;
    const passB = 'strong cloud password b 2026';

    // Device 1: Desktop (1440x900)
    const ctxDesktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const device1 = await ctxDesktop.newPage();

    // 1. Sign up as new User A -> must start with a completely empty workspace (zero demo data)
    await device1.goto('/signup');
    await device1.getByLabel('Name').fill('Cloud User A');
    await device1.getByLabel('Email').fill(emailA);
    await device1.getByLabel('Password', { exact: true }).fill(passA);
    await device1.getByLabel('Confirm', { exact: true }).fill(passA);
    await device1.getByRole('button', { name: 'Sign up' }).click();
    await expect(device1).toHaveURL(/\/welcome$/);

    // Onboarding should NOT offer "load sample" or "clear sample" anymore, and starter tasks start empty
    await expect(device1.getByText(/clear sample|demo tasks/i)).toHaveCount(0);
    await device1.getByRole('button', { name: 'Skip' }).click();
    await expect(device1).toHaveURL(/\/today$/);

    await expect(device1.getByText('No tasks yet.')).toBeVisible();
    await expect(device1.getByText('No habits yet')).toBeVisible();
    await expect(device1.getByText('0', { exact: true })).toBeVisible();

    // Verify Weekly Report shows honest "No data yet"
    await device1.goto('/week');
    await expect(device1.getByText('No data yet')).toBeVisible();

    // 2. Add task, habit, Night Review, and adjustable Pomodoro session on Device 1 (Desktop)
    await device1.goto('/today');
    const taskA = `Cloud Sync Thesis ${unique}`;
    await device1.getByLabel('Global quick-add bar').fill(taskA);
    await device1.locator('form').getByRole('button', { name: 'Add', exact: true }).click();
    await device1.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(device1.getByRole('heading', { name: taskA })).toBeVisible();

    // Adjust timer to 30m and start linked to taskA
    await device1.getByRole('button', { name: `Start focus timer for ${taskA}` }).click();
    await device1.getByRole('button', { name: 'Increase focus time by 5 minutes' }).click();
    await expect(device1.getByText('30:00')).toBeVisible();
    await device1.getByRole('button', { name: 'Start focus timer', exact: true }).click();
    await expect(device1.getByRole('button', { name: 'Pause focus timer' })).toBeVisible();

    // Create a habit via the Habits card popup on Today
    const habitA = `Read Paper ${unique}`;
    await device1.getByRole('button', { name: 'Add habit' }).click();
    const habitModal = device1.getByRole('dialog');
    await habitModal.getByLabel('Name').fill(habitA);
    await habitModal.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(device1.getByText(habitA).first()).toBeVisible();

    // Save a Night Review
    await device1.goto('/review');
    await device1.getByRole('tab', { name: /Went well/ }).click();
    await device1.getByLabel(/Went well/).fill('Zero demo clutter in workspace');
    await device1.getByRole('tab', { name: /Fix/ }).click();
    await device1.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(device1.getByRole('button', { name: 'Update', exact: true })).toBeVisible();
    await expect(device1.getByText('Zero demo clutter in workspace')).toBeVisible();

    // 3. Log in with the SAME email + password on Device 2 (Tablet 820) and Device 3 (Phone 390)
    const ctxTablet = await browser.newContext({ viewport: { width: 820, height: 1180 } });
    const device2 = await ctxTablet.newPage();
    await device2.goto('/login');
    await device2.getByLabel('Email').fill(emailA);
    await device2.getByLabel('Password', { exact: true }).fill(passA);
    await device2.getByRole('button', { name: 'Log in' }).click();
    await expect(device2).toHaveURL(/\/today$/);
    await expect(device2.getByRole('heading', { name: taskA })).toBeVisible();
    await expect(device2.getByText(habitA)).toBeVisible();
    await expect(device2.getByRole('button', { name: 'Pause focus timer' })).toBeVisible();

    const ctxPhone = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const device3 = await ctxPhone.newPage();
    await device3.goto('/login');
    await device3.getByLabel('Email').fill(emailA);
    await device3.getByLabel('Password', { exact: true }).fill(passA);
    await device3.getByRole('button', { name: 'Log in' }).click();
    await expect(device3).toHaveURL(/\/today$/);
    await expect(device3.getByRole('heading', { name: taskA })).toBeVisible();
    await expect(device3.getByText(habitA)).toBeVisible();

    // 4. Edit on Device 2 (add a new task) -> appears on Device 1 on visibility/focus sync without manual refresh
    await device1.goto('/today');
    const taskFromTablet = `Added From Tablet ${unique}`;
    await device2.getByLabel('Global quick-add bar').fill(taskFromTablet);
    await device2.getByRole('button', { name: 'Add', exact: true }).click();
    await device2.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(device2.getByRole('heading', { name: taskFromTablet })).toBeVisible();

    await device1.evaluate(() => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(device1.getByRole('heading', { name: taskFromTablet })).toBeVisible({ timeout: 10000 });

    // 5. Offline add on Device 1 -> reconnect -> syncs once with zero duplicates on Device 2 & reload
    const offlineTask = `Offline Queued ${unique}`;
    await ctxDesktop.setOffline(true);
    await device1.evaluate(() => window.dispatchEvent(new Event('offline')));
    await device1.getByLabel('Global quick-add bar').fill(offlineTask);
    await device1.getByRole('button', { name: 'Add', exact: true }).click();
    await device1.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(device1.getByText(/Offline\. Will sync\. \(1\)/).first()).toBeVisible();

    await ctxDesktop.setOffline(false);
    await device1.evaluate(() => window.dispatchEvent(new Event('online')));
    await device1.waitForTimeout(500);
    await device1.goto('/matrix');
    await expect(device1.getByRole('heading', { name: offlineTask })).toBeVisible();
    await device1.reload();
    await expect(device1.getByRole('heading', { name: offlineTask })).toHaveCount(1);

    await device2.goto('/matrix');
    await expect(device2.getByRole('heading', { name: offlineTask })).toHaveCount(1);

    // 6. Log out User A on Device 1, then sign up/log in as User B on the SAME browser context
    await device1.goto('/settings');
    await device1.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(device1).toHaveURL(/\/login$/);
    await expect(device1).toHaveTitle(/Rewind — Stop firefighting/);

    await device1.goto('/signup');
    await device1.getByLabel('Name').fill('Cloud User B');
    await device1.getByLabel('Email').fill(emailB);
    await device1.getByLabel('Password', { exact: true }).fill(passB);
    await device1.getByLabel('Confirm', { exact: true }).fill(passB);
    await device1.getByRole('button', { name: 'Sign up' }).click();
    await expect(device1).toHaveURL(/\/welcome$/);
    await device1.getByRole('button', { name: 'Skip' }).click();
    await expect(device1).toHaveURL(/\/today$/);

    // Verify ZERO leakage of User A tasks, habits, timer duration/state, or offline queue
    await expect(device1.getByText(taskA)).toHaveCount(0);
    await expect(device1.getByText(habitA)).toHaveCount(0);
    await expect(device1.getByText(offlineTask)).toHaveCount(0);
    await expect(device1.getByText('25:00')).toBeVisible();
    await expect(device1.getByText('No tasks yet.')).toBeVisible();

    // 7. Delete User B account cleanly -> redirected to /login & credentials no longer log in
    await device1.goto('/settings');
    await device1.getByRole('button', { name: 'Delete account' }).click();
    await device1.getByLabel(/Type email or password/).fill(emailB);
    await device1.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(device1).toHaveURL(/\/login$/);
    await expect(device1.getByRole('heading', { name: 'Log in' })).toBeVisible();

    await device1.getByLabel('Email', { exact: true }).fill(emailB);
    await device1.getByLabel('Password', { exact: true }).fill(passB);
    await device1.getByRole('button', { name: 'Log in' }).click();
    await expect(device1.getByRole('alert')).toContainText('Email or password is incorrect.');

    await ctxDesktop.close();
    await ctxTablet.close();
    await ctxPhone.close();
  });
});
