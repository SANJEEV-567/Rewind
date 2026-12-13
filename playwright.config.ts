import fs from 'fs';
import { defineConfig, devices } from '@playwright/test';

const chromeExe = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const localLaunchOptions =
  !process.env.CI && fs.existsSync(chromeExe) ? { executablePath: chromeExe } : undefined;
const port = process.env.PLAYWRIGHT_PORT || '3005';
const baseURL = process.env.PLAYWRIGHT_BASE_URL || `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests',
  reporter: [['list']],
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL,
    trace: 'on-first-retry',
    launchOptions: localLaunchOptions,
  },
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: 'node ./node_modules/tsx/dist/cli.mjs server.ts',
        env: {
          PORT: port,
          NODE_ENV: 'production',
          CRON_SECRET: process.env.CRON_SECRET || 'test-cron-secret-value',
        },
        url: `${baseURL}/api/health`,
        reuseExistingServer: false,
        timeout: 30_000,
      },
  projects: [
    {
      name: 'desktop-1440',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'laptop-1280',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'tablet-820',
      use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 } },
    },
    {
      name: 'mobile-390',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
  ],
});
