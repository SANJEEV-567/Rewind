import fs from 'node:fs';
import { chromium } from '@playwright/test';

const chromeExe = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const launchOptions =
  !process.env.CI && fs.existsSync(chromeExe)
    ? { headless: true, executablePath: chromeExe }
    : { headless: true };

const targetUrl = (process.argv[2] || process.env.SMOKE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

async function assertHttp(path, expectedStatus) {
  const res = await fetch(`${targetUrl}${path}`);
  if (res.status !== expectedStatus) {
    throw new Error(`Expected ${path} -> ${expectedStatus}, received ${res.status}`);
  }
}

async function run() {
  console.log(`Running post-deploy smoke checks against ${targetUrl}...`);

  await assertHttp('/api/health', 200);
  await assertHttp('/api/workspace', 401);
  await assertHttp('/manifest.json', 200);
  await assertHttp('/favicon.ico', 200);

  const browser = await chromium.launch(launchOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const runtimeErrors = [];
    page.on('pageerror', (err) => runtimeErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (
          !text.includes('401') &&
          !text.includes('Unauthorized') &&
          !text.includes('ERR_NAME_NOT_RESOLVED')
        ) {
          runtimeErrors.push(`console.error: ${text}`);
        }
      }
    });
    page.on('response', (res) => {
      if (res.url().startsWith(targetUrl) && res.status() >= 500) {
        runtimeErrors.push(`HTTP ${res.status()} on ${res.url()}`);
      }
    });

    for (const route of ['/', '/login', '/signup', '/today']) {
      await page.goto(`${targetUrl}${route}`, { waitUntil: 'domcontentloaded' });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      if (overflow) {
        throw new Error(`Horizontal overflow detected on ${route}`);
      }
    }

    if (runtimeErrors.length > 0) {
      throw new Error(`Uncaught runtime page errors: ${runtimeErrors.join('; ')}`);
    }
  } finally {
    await browser.close();
  }

  console.log('Post-deploy smoke check passed cleanly.');
}

run().catch((err) => {
  console.error('SMOKE CHECK FAILED:', err.message);
  process.exit(1);
});
