import { expect, test } from '@playwright/test';

test.describe('REWIND Email + Password Authentication Flows', () => {
  test('protected route redirects when logged out; signup, onboarding, refresh persistence, wrong password neutral error, forgot/reset, settings change password & delete work', async ({
    page,
  }) => {
    const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const email = `e2e.${unique}@university.edu`;
    const password = 'correct horse battery staple';
    const nextPassword = 'calm morning planning 2026';

    // 1. Visiting protected route while logged out redirects to /login
    await page.goto('/today');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Log in to REWIND' })).toBeVisible();

    // Verify no horizontal overflow at active viewport (1440 / 1280 / 820 / 390)
    const overflowOnLogin = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflowOnLogin).toBe(false);

    // 2. Navigate to /signup and test show/hide password toggle + strength indicator + validation
    await page.getByRole('button', { name: 'New here? Sign up' }).click();
    await expect(page).toHaveURL(/\/signup$/);
    await expect(page.getByRole('heading', { name: 'Create your REWIND account' })).toBeVisible();

    await page.getByLabel('Name').fill('E2E Student');
    await page.getByLabel('Email Address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Show password' }).first().click();
    await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
    await page.getByLabel('Confirm Password', { exact: true }).fill(password);
    await expect(page.getByText(/Strength: Strong/)).toBeVisible();

    await page.getByRole('button', { name: 'Create Account' }).click();

    // 3. Reaches onboarding (/welcome) then /today
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await expect(page).toHaveURL(/\/today$/);

    // 4. Refresh persists session cleanly via HttpOnly cookie
    await page.reload();
    await expect(page).toHaveURL(/\/today$/);

    // 5. Visiting /login while logged in redirects to /today
    await page.goto('/login');
    await expect(page).toHaveURL(/\/today$/);

    // 6. Log out from Settings, then test wrong password shows neutral error
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Email Address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('wrong-password-123');
    await page.getByRole('button', { name: 'Log In' }).click();
    await expect(page.getByRole('alert')).toContainText('Email or password is incorrect.');

    // 7. Forgot password shows neutral confirmation message
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await expect(page).toHaveURL(/\/forgot-password$/);
    await page.getByLabel('Email Address').fill(email);
    await page.getByRole('button', { name: 'Send Reset Link' }).click();
    await expect(page.getByRole('status')).toContainText(
      'If that email exists, we sent a reset link.'
    );

    // 8. Reset password without token handles expired/missing session gracefully
    await page.goto('/reset-password?error=otp_expired');
    await expect(page.getByRole('alert')).toContainText('invalid or has expired');
    await expect(page.getByRole('button', { name: 'Request a New Reset Link' })).toBeVisible();

    // 9. Log back in, change password in Settings, visit core routes with zero console errors, then delete account
    await page.goto('/login');
    await page.getByLabel('Email Address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log In' }).click();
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
      '/habits',
      '/review',
      '/week',
      '/insights',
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
    await page.getByRole('button', { name: /Save to Q/ }).click();
    await expect(page.getByRole('heading', { name: taskTitle })).toBeVisible();

    await page.getByRole('button', { name: `Move ${taskTitle} to another quadrant` }).click();
    await page.getByRole('button', { name: /Q1 ·/ }).click();

    await page.getByRole('button', { name: `Start focus timer for ${taskTitle}` }).click();
    await page.getByRole('button', { name: 'Start focus timer', exact: true }).click();
    await page.waitForTimeout(1100);
    await page.getByRole('button', { name: 'Stop and log focus session' }).click();

    await page.getByRole('button', { name: `Complete "${taskTitle}"` }).click();

    await page.goto('/habits');
    await expect(page.getByRole('heading', { name: /Habits/ })).toBeVisible();

    await page.goto('/review');
    await page.getByRole('button', { name: /Save Night Review|Update Night Review/ }).click();

    await page.goto('/week');
    await expect(page.getByText(/focus minutes logged/)).toBeVisible();

    await page.goto('/settings');
    await page.getByLabel('Current Password', { exact: true }).first().fill(password);
    await page.getByLabel('New Password', { exact: true }).fill(nextPassword);
    await page.getByLabel('Confirm New Password', { exact: true }).fill(nextPassword);
    await page.getByRole('button', { name: 'Update Password' }).click();
    await expect(page.getByText('Password updated cleanly.')).toBeVisible();

    // Delete account requiring typed email confirmation
    await page.getByRole('button', { name: 'Delete Account & All Data' }).click();
    await page.getByLabel(/Type your email/).fill(email);
    await page.getByRole('button', { name: 'Confirm Delete' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});
