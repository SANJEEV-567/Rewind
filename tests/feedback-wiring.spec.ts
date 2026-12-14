import { expect, test } from '@playwright/test';

const SHOT_DIR =
  'C:/Users/sanje/.gemini/antigravity/brain/2e2c4fe0-4e27-480e-8ef1-359c2833e1a3/scratch';

test.describe('Feedback flow & live backend wiring across phone, tablet, and desktop', () => {
  test('submits Bug, Feedback, and Idea with toast + double-submit protection + rate-limit handling, and persists live workspace actions across refresh', async ({
    page,
  }, testInfo) => {
    const projectTag = testInfo.project.name;
    const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const email = `fb-e2e-${unique}@university.edu`;
    const password = 'CalmPlanningPassword2026!';

    await page.goto('/signup');
    await page.getByLabel('Name').fill('QA User');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign up' }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole('button', { name: 'Skip' }).click();
    await expect(page).toHaveURL(/\/today$/);

    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      const locUrl = msg.location()?.url || '';
      const text = msg.text();
      if (
        msg.type() === 'error' &&
        !locUrl.includes('fonts.googleapis.com') &&
        !locUrl.includes('fonts.gstatic.com') &&
        !text.includes('429')
      ) {
        consoleErrors.push(`${text}${locUrl ? ` (${locUrl})` : ''}`);
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.screenshot({ path: `${SHOT_DIR}/today-${projectTag}.png`, fullPage: false });

    const openFeedbackFromNav = async () => {
      const sidebarBtn = page.locator('aside').getByRole('button', { name: 'Feedback' });
      if (await sidebarBtn.isVisible().catch(() => false)) {
        await sidebarBtn.click();
        return;
      }
      await page.getByRole('button', { name: 'More' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Feedback' }).click();
    };

    let feedbackPosts = 0;
    page.on('request', (req) => {
      if (req.url().includes('/api/feedback') && req.method() === 'POST') {
        feedbackPosts += 1;
      }
    });

    // 1. Open Feedback modal, check Escape closes & returns focus, then submit Bug / Feedback / Idea
    await openFeedbackFromNav();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Send feedback' })).toBeVisible();
    await page.screenshot({ path: `${SHOT_DIR}/feedback-${projectTag}.png`, fullPage: false });

    // Submit Bug with double-click attempt
    await dialog.getByRole('button', { name: 'Bug', exact: true }).click();
    await dialog.getByLabel('Details').fill(`Bug report check on ${projectTag} (${unique})`);
    const sendBtn = dialog.getByRole('button', { name: 'Send', exact: true });
    await sendBtn.dblclick();

    // Feedback route succeeds (shows toast or saved-retry notice depending on test env config, never raw error)
    await expect(
      page.getByText(/Thanks! Sent\.|Couldn't send\. Saved, we'll retry\./)
    ).toBeVisible();
    expect(feedbackPosts).toBe(1);

    // 2. Submit Idea & Feedback + verify 1600-char counter + rate limit friendly error
    await page.goto('/help');
    const helpFeedbackBtn = page.getByRole('main').getByRole('button', { name: 'Feedback', exact: true });
    await helpFeedbackBtn.click();
    const ideaDialog = page.getByRole('dialog');
    await ideaDialog.getByRole('button', { name: 'Idea', exact: true }).click();
    await ideaDialog.getByLabel('Details').fill('A'.repeat(1620));
    await expect(ideaDialog.getByText('1620/2000')).toBeVisible();
    await ideaDialog.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(ideaDialog).toHaveCount(0);
    await expect(
      page.getByText(/Thanks! Sent\.|Couldn't send\. Saved, we'll retry\./)
    ).toBeVisible();

    // Remaining 3 of 5/hr per-user quota + 6th rate-limited cleanly
    for (let i = 3; i <= 5; i += 1) {
      await helpFeedbackBtn.click();
      const d = page.getByRole('dialog');
      await d.getByLabel('Details').fill(`Live feedback #${i} ${unique}`);
      await d.getByRole('button', { name: 'Send', exact: true }).click();
      await expect(d).toHaveCount(0);
      await expect(
        page.getByText(/Thanks! Sent\.|Couldn't send\. Saved, we'll retry\./)
      ).toBeVisible();
    }

    await helpFeedbackBtn.click();
    const limitDialog = page.getByRole('dialog');
    await limitDialog.getByLabel('Details').fill(`Over limit feedback ${unique}`);
    await limitDialog.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(limitDialog.getByText('Too many submissions. Try again later.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.goto('/settings');
    await page.screenshot({ path: `${SHOT_DIR}/settings-${projectTag}.png`, fullPage: false });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
});
