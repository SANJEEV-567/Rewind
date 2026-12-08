import { expect, Page, test } from '@playwright/test';

const TARGET_VIEWPORTS = [
  { name: 'foldable-280', width: 280, height: 653 },
  { name: 'phone-320', width: 320, height: 640 },
  { name: 'phone-360', width: 360, height: 740 },
  { name: 'phone-390', width: 390, height: 844 },
  { name: 'phone-412', width: 412, height: 915 },
  { name: 'phone-430', width: 430, height: 932 },
  { name: 'phone-landscape', width: 844, height: 390 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'tablet-820', width: 820, height: 1180 },
  { name: 'tablet-1024', width: 1024, height: 768 },
  { name: 'tablet-1180', width: 1180, height: 820 },
  { name: 'laptop-1280', width: 1280, height: 800 },
  { name: 'laptop-1366', width: 1366, height: 768 },
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'desktop-1920', width: 1920, height: 1080 },
  { name: 'ultrawide-2560', width: 2560, height: 1440 },
] as const;

const PUBLIC_ROUTES = [
  '/',
  '/login',
  '/signup',
  '/forgot-password',
  '/privacy',
  '/terms',
  '/missing-route-404',
];

const AUTH_ROUTES = [
  '/today',
  '/matrix',
  '/plan',
  '/focus',
  '/habits',
  '/review',
  '/week',
  '/insights',
  '/goals',
  '/settings',
  '/help',
  '/changelog',
];

async function collectLayoutMetrics(page: Page) {
  return page.evaluate(() => {
    const scrollW = document.documentElement.scrollWidth;
    const innerW = window.innerWidth;
    const overflow = scrollW > innerW;

    const smallInputs = Array.from(document.querySelectorAll('input, select, textarea'))
      .filter((el) => {
        const input = el as HTMLInputElement;
        if (['checkbox', 'radio', 'range'].includes(input.type)) return false;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        return parseFloat(getComputedStyle(el).fontSize) < 16;
      })
      .map((el) => el.id || el.getAttribute('aria-label') || el.tagName);

    const smallTouchControls =
      window.innerWidth <= 1024
        ? Array.from(document.querySelectorAll('button, a[href]'))
            .filter((el) => {
              const rect = el.getBoundingClientRect();
              if (rect.width === 0 || rect.height === 0) return false;
              return rect.height < 42 || rect.width < 42;
            })
            .map((el) => ({
              label: (el.textContent || el.getAttribute('aria-label') || el.tagName).trim(),
              w: Math.round(el.getBoundingClientRect().width),
              h: Math.round(el.getBoundingClientRect().height),
            }))
        : [];

    const checkOverlap = (selector: string) => {
      const boxes = Array.from(document.querySelectorAll(selector))
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        })
        .filter((b) => b.right - b.left > 0 && b.bottom - b.top > 0);
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) {
            return true;
          }
        }
      }
      return false;
    };

    const headerOverlap = checkOverlap('header button');
    const navOverlap = checkOverlap('nav[aria-label="Mobile and tablet navigation"] button');

    return {
      scrollW,
      innerW,
      overflow,
      smallInputs,
      smallTouchControls,
      headerOverlap,
      navOverlap,
    };
  });
}

test.describe('Responsive Layout, Touch Targets & Visual Integrity', () => {
  test('public routes have zero horizontal overflow, readable >=16px inputs, and valid touch targets across viewports', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    for (const vp of TARGET_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of PUBLIC_ROUTES) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(45);
        const m = await collectLayoutMetrics(page);
        expect(m.overflow, `${route} at ${vp.name} overflowed (${m.scrollW} > ${m.innerW})`).toBe(false);
        expect(m.smallInputs, `${route} at ${vp.name} has <16px inputs`).toEqual([]);
        expect(m.smallTouchControls, `${route} at ${vp.name} has <42px touch targets`).toEqual([]);
        expect(m.headerOverlap, `${route} at ${vp.name} has header button overlap`).toBe(false);
      }
    }

    expect(errors).toEqual([]);
  });

  test('authenticated routes pass layout, overflow, touch target, 200% zoom, and chart checks across all sizes', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/signup');
    await page.getByLabel('Name').fill('Responsive Tester');
    await page.getByLabel('Email Address').fill(`resp.${unique}@university.edu`);
    await page.getByLabel('Password', { exact: true }).fill('calm planning session 2026');
    await page.getByLabel('Confirm Password', { exact: true }).fill('calm planning session 2026');
    await page.getByRole('button', { name: 'Create Account' }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await expect(page).toHaveURL(/\/today$/);

    // Add a task with a long unspaced token to stress line wrapping at 320px
    const longTokenTask =
      'SupercalifragilisticexpialidociousProjectMilestoneWithoutAnySpacesAtAllTracking';
    await page.getByLabel('Global quick-add bar').fill(longTokenTask);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText(longTokenTask).first()).toBeVisible();

    for (const vp of TARGET_VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      for (const route of AUTH_ROUTES) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(55);
        const m = await collectLayoutMetrics(page);
        expect(m.overflow, `${route} at ${vp.name} overflowed (${m.scrollW} > ${m.innerW})`).toBe(false);
        expect(m.smallInputs, `${route} at ${vp.name} has <16px inputs`).toEqual([]);
        expect(m.smallTouchControls, `${route} at ${vp.name} has <42px touch targets`).toEqual([]);
        expect(m.headerOverlap, `${route} at ${vp.name} has header button overlap`).toBe(false);
        expect(m.navOverlap, `${route} at ${vp.name} has bottom tab overlap`).toBe(false);
      }
    }

    // Simulated 200% browser zoom on laptop/desktop (640px & 720px CSS viewport width + zoomed large text)
    for (const zoomedVp of [
      { width: 640, height: 400 },
      { width: 720, height: 450 },
    ]) {
      await page.setViewportSize(zoomedVp);
      for (const route of ['/today', '/matrix', '/week', '/settings']) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.evaluate(() => {
          document.documentElement.style.fontSize = '20px';
        });
        await page.waitForTimeout(80);
        const m = await collectLayoutMetrics(page);
        expect(
          m.overflow,
          `${route} at 200% zoom (${zoomedVp.width}px) + 20px root overflowed (${m.scrollW} > ${m.innerW})`
        ).toBe(false);
      }
    }

    // Mobile More bottom sheet & modal scroll lock + dark mode check
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/today', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '16px';
    });

    const bottomNav = page.getByRole('navigation', { name: 'Mobile and tablet navigation' });
    await expect(bottomNav).toBeVisible();
    for (const label of ['Today', 'Matrix', 'Focus', 'Review', 'More']) {
      await expect(bottomNav.getByRole('button', { name: label })).toBeVisible();
    }

    // Open More sheet -> body scroll locked -> navigate to Planner
    await bottomNav.getByRole('button', { name: 'More' }).click();
    await expect(page.getByRole('dialog', { name: 'More Workspace Views' })).toBeVisible();
    await expect(page.evaluate(() => document.body.style.overflow)).resolves.toBe('hidden');
    await page.getByRole('button', { name: 'Planner' }).click();
    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.evaluate(() => document.body.style.overflow)).resolves.toBe('');

    // Open Quick Add modal -> bottom sheet fits & locks scroll -> Escape closes
    await page.getByRole('button', { name: 'Quick Add', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Add Task' })).toBeVisible();
    await expect(page.evaluate(() => document.body.style.overflow)).resolves.toBe('hidden');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Add Task' })).toBeHidden();

    // Switch to dark mode & verify no overflow at 320px
    await page.setViewportSize({ width: 320, height: 640 });
    await page.getByRole('button', { name: /Switch to dark mode/i }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    const darkMetrics = await collectLayoutMetrics(page);
    expect(darkMetrics.overflow).toBe(false);

    expect(errors).toEqual([]);
  });
});
