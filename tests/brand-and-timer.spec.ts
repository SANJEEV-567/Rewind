import { expect, test } from '@playwright/test';

test.describe('Rewind Brand Assets & Adjustable Pomodoro Timer', () => {
  test('serves crisp brand SVGs, favicon, PWA icons, and OG image', async ({ request }) => {
    for (const assetPath of [
      '/favicon.ico',
      '/icon.svg',
      '/apple-touch-icon.png',
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/pwa-maskable-512x512.png',
      '/og-image.png',
      '/manifest.json',
      '/brand/logo-mark.svg',
      '/brand/logo-lockup.svg',
      '/brand/logo-lockup-dark.svg',
      '/brand/logo-mono.svg',
      '/brand/email-lockup.png',
    ]) {
      const res = await request.get(assetPath);
      expect(res.status(), `Asset ${assetPath} should return 200`).toBe(200);
    }

    const manifest = (await (await request.get('/manifest.json')).json()) as {
      name: string;
      short_name: string;
      theme_color: string;
    };
    expect(manifest.name).toBe('Rewind');
    expect(manifest.short_name).toBe('Rewind');
    expect(manifest.theme_color).toBe('#1C1D21');
  });

  test('renders logo and persists adjustable timer settings, refresh recovery, +5m adjustment, and focus log across re-login', async ({
    page,
  }) => {
    const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const email = `timer.${unique}@university.edu`;
    const password = 'calm planning session 2026';

    // Landing header shows Rewind logo
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Rewind' }).first()).toBeVisible();

    // Sign up & skip onboarding
    await page.goto('/signup');
    await page.getByLabel('Name').fill('Timer Tester');
    await page.getByLabel('Email Address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create Account' }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await expect(page).toHaveURL(/\/today$/);

    // Logo visible in sidebar/header
    await expect(page.getByRole('button', { name: 'Rewind' }).first()).toBeVisible();

    // Brand-new account starts empty (zero sample tasks); create one real task first
    const taskTitle = `Real Focus Task ${unique}`;
    await expect(page.getByText('Your active queue is clear.')).toBeVisible();
    await page.getByLabel('Global quick-add bar').fill(taskTitle);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm & Save' }).click();
    await expect(page.getByRole('heading', { name: taskTitle })).toBeVisible();

    // Link that task to the Pomodoro timer
    await page.getByRole('button', { name: `Start focus timer for ${taskTitle}` }).click();

    // Adjust focus duration with + and - steppers (25 -> 30 -> 25 -> 30)
    await page.getByRole('button', { name: 'Increase focus time by 5 minutes' }).click();
    await expect(page.getByText('30:00')).toBeVisible();
    await page.getByRole('button', { name: 'Decrease focus time by 5 minutes' }).click();
    await expect(page.getByText('25:00')).toBeVisible();
    await page.getByRole('button', { name: 'Increase focus time by 5 minutes' }).click();
    await expect(page.getByText('30:00')).toBeVisible();

    // Start session -> refresh mid-session -> confirm it resumes running
    await page.getByRole('button', { name: 'Start focus timer', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pause focus timer' })).toBeVisible();
    await page.waitForTimeout(1100);

    await page.reload();
    await expect(page).toHaveURL(/\/today$/);
    await expect(page.getByRole('button', { name: 'Pause focus timer' })).toBeVisible();

    // Adjust +5m mid-session -> finish & log
    await page.getByRole('button', { name: 'Increase remaining time by 5 minutes' }).click();
    await expect(page.getByText(/34:|35:/)).toBeVisible();
    await page.getByRole('button', { name: 'Stop and log focus session' }).click();
    await expect(page.getByText(new RegExp(`Logged .* to "${taskTitle}"`))).toBeVisible();

    // Log out & log back in -> confirm saved 30m focus setting persists per account
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Email Address', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Log In' }).click();
    await expect(page).toHaveURL(/\/today$/);
    await expect(page.getByText('30:00')).toBeVisible();
  });
});
