# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: auth.spec.ts >> REWIND Email + Password Authentication Flows >> protected route redirects when logged out; signup, onboarding, refresh persistence, wrong password neutral error, forgot/reset, settings change password & delete work
- Location: tests\auth.spec.ts:4:3

# Error details

```
Error: locator.fill: Error: strict mode violation: getByLabel('Confirm Password') resolved to 2 elements:
    1) <input value="" required="" minlength="8" type="password" autocomplete="new-password" id="signup-confirm-password" placeholder="Re-enter your password" class="w-full pl-10 pr-12 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm text-[var(--ink-primary)] min-h-[44px] focus:outline-none focus:border-[var(--brand-primary)]"/> aka getByRole('textbox', { name: 'Confirm Password' })
    2) <button type="button" aria-pressed="false" aria-label="Show confirm password" class="absolute right-1.5 inline-flex items-center justify-center w-10 h-10 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]">…</button> aka getByRole('button', { name: 'Show confirm password' })

Call log:
  - waiting for getByLabel('Confirm Password')

```

# Page snapshot

```yaml
- generic [ref=e4]:
  - complementary [ref=e5]:
    - generic [ref=e6]:
      - generic [ref=e7]: REWIND
      - heading "Stop firefighting. Start planning." [level=2] [ref=e11]
      - paragraph [ref=e12]: Sort your day into Q1–Q4, cap crisis work to 3 Do-Now tasks, protect deep Q2 blocks, and close with a 30-second Night Review.
    - list [ref=e13]:
      - listitem [ref=e14]:
        - generic [ref=e18]: Overdue items roll forward gently — never labeled failed.
      - listitem [ref=e19]:
        - generic [ref=e23]: Forgiving habit streaks pause on one missed day instead of zeroing.
      - listitem [ref=e24]:
        - generic [ref=e28]: Only you can see your data.
  - generic [ref=e29]:
    - button "Back to Home" [ref=e31]
    - generic [ref=e34]:
      - heading "Create your REWIND account" [level=1] [ref=e35]
      - paragraph [ref=e36]: 30 seconds a day to stop firefighting and start planning.
    - generic [ref=e37]:
      - generic [ref=e38]:
        - generic [ref=e39]: Name
        - textbox "Name" [ref=e41]:
          - /placeholder: Aarav Mehta
          - text: E2E Student
      - generic [ref=e42]:
        - generic [ref=e43]: Email Address
        - textbox "Email Address" [ref=e45]:
          - /placeholder: you@university.edu
          - text: e2e.1796625064330-2148@university.edu
      - generic [ref=e46]:
        - generic [ref=e47]:
          - generic [ref=e48]: Password
          - generic [ref=e49]:
            - textbox "Password" [ref=e50]:
              - /placeholder: At least 8 characters (12+ recommended)
              - text: correct horse battery staple
            - button "Hide password" [active] [pressed] [ref=e51]
        - paragraph [ref=e63]:
          - generic [ref=e64]: "Strength: Strong"
          - text: — Great length. Long passphrases are easy to remember and hard to guess.
      - generic [ref=e65]:
        - generic [ref=e66]: Confirm Password
        - generic [ref=e67]:
          - textbox "Confirm Password" [ref=e68]:
            - /placeholder: Re-enter your password
          - button "Show confirm password" [ref=e69]
      - button "Create Account" [ref=e73]
      - paragraph [ref=e74]:
        - text: Already have an account?
        - button "Log in" [ref=e75]
```

# Test source

```ts
  1  | import { expect, test } from '@playwright/test';
  2  | 
  3  | test.describe('REWIND Email + Password Authentication Flows', () => {
  4  |   test('protected route redirects when logged out; signup, onboarding, refresh persistence, wrong password neutral error, forgot/reset, settings change password & delete work', async ({
  5  |     page,
  6  |   }) => {
  7  |     const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  8  |     const email = `e2e.${unique}@university.edu`;
  9  |     const password = 'correct horse battery staple';
  10 |     const nextPassword = 'calm morning planning 2026';
  11 | 
  12 |     // 1. Visiting protected route while logged out redirects to /login
  13 |     await page.goto('/today');
  14 |     await expect(page).toHaveURL(/\/login$/);
  15 |     await expect(page.getByRole('heading', { name: 'Log in to REWIND' })).toBeVisible();
  16 | 
  17 |     // Verify no horizontal overflow at active viewport (1440 / 1280 / 820 / 390)
  18 |     const overflowOnLogin = await page.evaluate(
  19 |       () => document.documentElement.scrollWidth > window.innerWidth
  20 |     );
  21 |     expect(overflowOnLogin).toBe(false);
  22 | 
  23 |     // 2. Navigate to /signup and test show/hide password toggle + strength indicator + validation
  24 |     await page.getByRole('button', { name: 'New here? Sign up' }).click();
  25 |     await expect(page).toHaveURL(/\/signup$/);
  26 |     await expect(page.getByRole('heading', { name: 'Create your REWIND account' })).toBeVisible();
  27 | 
  28 |     await page.getByLabel('Name').fill('E2E Student');
  29 |     await page.getByLabel('Email Address').fill(email);
  30 |     await page.getByLabel('Password', { exact: true }).fill(password);
  31 |     await page.getByRole('button', { name: 'Show password' }).first().click();
  32 |     await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
> 33 |     await page.getByLabel('Confirm Password').fill(password);
     |                                               ^ Error: locator.fill: Error: strict mode violation: getByLabel('Confirm Password') resolved to 2 elements:
  34 |     await expect(page.getByText(/Strength: Strong/)).toBeVisible();
  35 | 
  36 |     await page.getByRole('button', { name: 'Create Account' }).click();
  37 | 
  38 |     // 3. Reaches onboarding (/welcome) then /today
  39 |     await expect(page).toHaveURL(/\/welcome$/);
  40 |     await page.getByRole('button', { name: 'Skip for now' }).click();
  41 |     await expect(page).toHaveURL(/\/today$/);
  42 | 
  43 |     // 4. Refresh persists session cleanly via HttpOnly cookie
  44 |     await page.reload();
  45 |     await expect(page).toHaveURL(/\/today$/);
  46 | 
  47 |     // 5. Visiting /login while logged in redirects to /today
  48 |     await page.goto('/login');
  49 |     await expect(page).toHaveURL(/\/today$/);
  50 | 
  51 |     // 6. Log out from Settings, then test wrong password shows neutral error
  52 |     await page.goto('/settings');
  53 |     await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  54 |     await expect(page).toHaveURL(/\/login$/);
  55 | 
  56 |     await page.getByLabel('Email Address').fill(email);
  57 |     await page.getByLabel('Password', { exact: true }).fill('wrong-password-123');
  58 |     await page.getByRole('button', { name: 'Log In' }).click();
  59 |     await expect(page.getByRole('alert')).toContainText('Email or password is incorrect.');
  60 | 
  61 |     // 7. Forgot password shows neutral confirmation message
  62 |     await page.getByRole('button', { name: 'Forgot password?' }).click();
  63 |     await expect(page).toHaveURL(/\/forgot-password$/);
  64 |     await page.getByLabel('Email Address').fill(email);
  65 |     await page.getByRole('button', { name: 'Send Reset Link' }).click();
  66 |     await expect(page.getByRole('status')).toContainText(
  67 |       'If that email exists, we sent a reset link.'
  68 |     );
  69 | 
  70 |     // 8. Reset password without token handles expired/missing session gracefully
  71 |     await page.goto('/reset-password?error=otp_expired');
  72 |     await expect(page.getByRole('alert')).toContainText('invalid or has expired');
  73 |     await expect(page.getByRole('button', { name: 'Request a New Reset Link' })).toBeVisible();
  74 | 
  75 |     // 9. Log back in, change password in Settings, verify old password rejected & new works, then delete account
  76 |     await page.goto('/login');
  77 |     await page.getByLabel('Email Address').fill(email);
  78 |     await page.getByLabel('Password', { exact: true }).fill(password);
  79 |     await page.getByRole('button', { name: 'Log In' }).click();
  80 |     await expect(page).toHaveURL(/\/today$/);
  81 | 
  82 |     await page.goto('/settings');
  83 |     await page.getByLabel('Current Password').first().fill(password);
  84 |     await page.getByLabel('New Password', { exact: true }).fill(nextPassword);
  85 |     await page.getByLabel('Confirm New Password').fill(nextPassword);
  86 |     await page.getByRole('button', { name: 'Update Password' }).click();
  87 |     await expect(page.getByText('Password updated cleanly.')).toBeVisible();
  88 | 
  89 |     // Delete account requiring typed email confirmation
  90 |     await page.getByRole('button', { name: 'Delete Account & All Data' }).click();
  91 |     await page.getByLabel(/Type your email/).fill(email);
  92 |     await page.getByRole('button', { name: 'Confirm Delete' }).click();
  93 |     await expect(page).toHaveURL(/\/login$/);
  94 |   });
  95 | });
  96 | 
```