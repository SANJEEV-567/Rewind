import { expect, test } from '@playwright/test';

test.describe('REWIND Email + Password Authentication Flows', () => {
  test('protected route redirects when logged out; signup, onboarding, refresh persistence, wrong password neutral error, forgot/reset, settings change password & delete work', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const email = `e2e.${unique}@university.edu`;
    const password = 'correct horse battery staple';
    const nextPassword = 'calm morning planning 2026';

    // 1. Visiting protected route while logged out redirects to /login
    await page.goto('/today');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();

    // Verify no horizontal overflow at active viewport (1440 / 1280 / 820 / 390)
    const overflowOnLogin = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowOnLogin).toBe(false);

    // 2. Navigate to /signup and test show/hide password toggle + strength indicator + validation
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByRole('heading', { name: 'Sign up' })).toBeVisible();
    await expect(page.getByText(/Check your email address/)).toBeVisible();

    await page.getByLabel('Name').fill('E2E Student');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Show password' }).first().click();
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
    await page.getByLabel('Confirm', { exact: true }).fill(password);
    await expect(page.getByText(/Strong/)).toBeVisible();

    await page.getByRole('button', { name: 'Sign up' }).click();

    // 3. Reaches onboarding (/welcome) then /today
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page).toHaveURL(/\/today$/);

    // 4. Refresh persists session cleanly via HttpOnly cookie
    await page.reload();
    await expect(page).toHaveURL(/\/today$/);

    // 5. Visiting /login while logged in redirects to /today
    await page.goto('/login');
    await expect(page).toHaveURL(/\/today$/);

    // 6. Log out from Settings, then test wrong password shows neutral error
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('wrong-password-123');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByRole('alert')).toContainText('Email or password is incorrect.');

    // 6b. Duplicate email signup shows neutral guidance under 10 words + Log in link
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await page.getByLabel('Name').fill('Duplicate Student');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page.getByRole('alert')).toContainText('Try logging in instead.');
    await page.getByRole('button', { name: 'Log in' }).first().click();
    await expect(page).toHaveURL(/\/login$/);

    // 7. Forgot password shows neutral confirmation message
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send link' }).click();
    await expect(page.getByRole('status')).toContainText(
      'If that email exists, we sent a reset link.'
    );

    // 8. Reset password without token handles expired/missing session gracefully
    await page.goto('/reset-password?error=otp_expired');
    await expect(page.getByRole('alert')).toContainText('invalid or has expired');
    await expect(page.getByRole('button', { name: 'New link' })).toBeVisible();

    // 9. Log back in, change password in Settings, visit core routes with zero console errors, then delete account
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page).toHaveURL(/\/today$/);

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      const text = msg.text();
      const locUrl = msg.location()?.url || '';
      const isExternalFont =
        locUrl.includes('fonts.googleapis.com') ||
        locUrl.includes('fonts.gstatic.com') ||
        text.includes('fonts.googleapis.com');
      if (msg.type() === 'error' && !isExternalFont) {
        consoleErrors.push(`${text}${locUrl ? ` (${locUrl})` : ''}`);
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    for (const appRoute of [
      '/today',
      '/matrix',
      '/plan',
      '/focus',
      '/review',
      '/week',
      '/goals',
      '/help',
      '/changelog',
      '/privacy',
      '/terms',
      '/settings',
    ]) {
      await page.goto(appRoute);
      await page.waitForLoadState('networkidle');
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow, `Horizontal overflow on ${appRoute}`).toBe(false);
    }
    expect(consoleErrors).toEqual([]);

    // Core flows: Add task -> Move quadrant -> Timer -> Complete -> Habits -> Review -> Week -> Settings
    await page.goto('/today');
    await expect(page).toHaveURL(/\/today$/);
    const taskTitle = `E2E Thesis Block ${unique}`;
    await page.getByRole('button', { name: 'Quick Add', exact: true }).click();
    await page.getByLabel('Task Title').fill(taskTitle);
    await page.getByRole('button', { name: 'Save task' }).click();
    await expect(page.getByRole('heading', { name: taskTitle })).toBeVisible();

    await page.getByRole('button', { name: `Move ${taskTitle} to another quadrant` }).click();
    await page.getByRole('button', { name: 'Move to Do Now' }).click();

    await page.getByRole('button', { name: `Start focus timer for ${taskTitle}` }).click();
    await page.getByRole('button', { name: 'Start focus timer', exact: true }).click();
    await page.waitForTimeout(1100);
    await page.getByRole('button', { name: 'Stop and log focus session' }).click();

    await page.getByRole('button', { name: `Complete "${taskTitle}"` }).click();

    // Legacy /habits and /insights URLs redirect cleanly to /today
    await page.goto('/habits');
    await expect(page).toHaveURL(/\/today$/);
    await page.goto('/insights');
    await expect(page).toHaveURL(/\/today$/);

    // Today Habits card: add, check/uncheck, persist across reload, edit, delete, and "Show all" after 4
    const habitName = `Read Notes ${unique}`;
    const updatedHabitName = `Read Summary ${unique}`;
    const habitsSection = page.locator('section', {
      has: page.getByRole('heading', { name: 'Habits', exact: true }),
    });
    await expect(habitsSection.getByText('No habits yet')).toBeVisible();
    await habitsSection.getByRole('button', { name: 'Add habit' }).click();
    const habitDialog = page.getByRole('dialog');
    await habitDialog.getByLabel('Name').fill(habitName);
    await habitDialog.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(habitsSection.getByText(habitName)).toBeVisible();
    await habitsSection.getByRole('button', { name: `Check ${habitName}` }).click();
    await expect(habitsSection.getByRole('button', { name: `Uncheck ${habitName}` })).toBeVisible();
    await expect(habitsSection.getByText('1/1')).toBeVisible();

    await page.reload();
    await expect(habitsSection.getByRole('button', { name: `Uncheck ${habitName}` })).toBeVisible();

    await habitsSection.getByRole('button', { name: `Habit actions for ${habitName}` }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await page.getByRole('dialog').getByLabel('Name').fill(updatedHabitName);
    await page.getByRole('dialog').getByRole('button', { name: 'Save', exact: true }).click();
    await expect(habitsSection.getByText(updatedHabitName)).toBeVisible();
    await habitsSection.getByRole('button', { name: `Habit actions for ${updatedHabitName}` }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await expect(habitsSection.getByText(updatedHabitName)).toHaveCount(0);

    for (let i = 1; i <= 5; i += 1) {
      await habitsSection.getByRole('button', { name: 'Add habit' }).click();
      await page.getByRole('dialog').getByLabel('Name').fill(`Habit ${i} ${unique}`);
      await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
    }
    await expect(habitsSection.getByText(`Habit 5 ${unique}`)).toHaveCount(0);
    await habitsSection.getByRole('button', { name: 'Show all', exact: true }).click();
    await expect(habitsSection.getByText(`Habit 5 ${unique}`)).toBeVisible();

    await page.goto('/review');
    await page.getByRole('tab', { name: /Fix/ }).click();
    await page.getByRole('button', { name: /^Save$|^Update$/ }).click();

    await page.goto('/week');
    await expect(page.getByText(/m focus/).first()).toBeVisible();

    await page.goto('/settings');
    await page.getByLabel('Current', { exact: true }).first().fill(password);
    await page.getByLabel('New', { exact: true }).fill(nextPassword);
    await page.getByLabel('Confirm', { exact: true }).fill(nextPassword);
    await page.getByRole('button', { name: 'Update password' }).click();
    await expect(page.getByText('Password updated cleanly.')).toBeVisible();

    // Delete account requiring typed email confirmation
    await page.getByRole('button', { name: 'Delete account' }).click();
    await page.getByLabel(/Type email or password/).fill(email);
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
