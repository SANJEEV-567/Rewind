import { describe, expect, it } from 'vitest';
import {
  AuthForgotPasswordSchema,
  AuthPasswordLoginSchema,
  AuthResetPasswordSchema,
  AuthSignupFormSchema,
  ChangeEmailSchema,
  ChangePasswordSchema,
  evaluatePasswordStrength,
  normalizeAuthError,
} from './sharedSchemas';

describe('Auth Zod Schemas & Password Rules', () => {
  it('accepts long passphrases without arbitrary composition rules', () => {
    const parsed = AuthSignupFormSchema.safeParse({
      name: 'Maya Rao',
      email: 'Maya@University.EDU ',
      password: 'correct horse battery staple',
      confirmPassword: 'correct horse battery staple',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe('maya@university.edu');
    }
  });

  it('rejects passwords shorter than 8 characters or mismatched confirmation', () => {
    const tooShort = AuthPasswordLoginSchema.safeParse({
      email: 'student@example.com',
      password: 'abc1234',
    });
    expect(tooShort.success).toBe(false);

    const mismatch = AuthSignupFormSchema.safeParse({
      name: 'Maya',
      email: 'student@example.com',
      password: 'longpassphrase',
      confirmPassword: 'differentpassphrase',
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues[0]?.message).toBe('Passwords do not match.');
    }
  });

  it('validates forgot-password, reset-password, change-password, and change-email schemas', () => {
    expect(AuthForgotPasswordSchema.safeParse({ email: 'bad-email' }).success).toBe(false);
    expect(AuthForgotPasswordSchema.safeParse({ email: 'a@b.com' }).success).toBe(true);

    expect(
      AuthResetPasswordSchema.safeParse({
        password: 'new-passphrase-12',
        confirmPassword: 'new-passphrase-12',
      }).success
    ).toBe(true);

    const samePwd = ChangePasswordSchema.safeParse({
      currentPassword: 'same-password-12',
      newPassword: 'same-password-12',
      confirmPassword: 'same-password-12',
    });
    expect(samePwd.success).toBe(false);

    expect(
      ChangeEmailSchema.safeParse({
        newEmail: 'new.address@university.edu',
        currentPassword: 'current-password-12',
      }).success
    ).toBe(true);
  });

  it('evaluates password strength smoothly with 12+ recommendation', () => {
    expect(evaluatePasswordStrength('short').score).toBe(0);
    expect(evaluatePasswordStrength('abcdefgh').score).toBe(1);
    expect(evaluatePasswordStrength('TwelveChars1').score).toBeGreaterThanOrEqual(2);
    expect(evaluatePasswordStrength('correct horse battery staple').score).toBe(3);
  });

  it('normalizes Supabase/server errors into neutral friendly messages', () => {
    expect(normalizeAuthError(new Error('Invalid login credentials')).message).toBe(
      'Email or password is incorrect.'
    );
    const unconfirmed = normalizeAuthError(new Error('Email not confirmed'));
    expect(unconfirmed.unconfirmed).toBe(true);
    expect(normalizeAuthError(new Error('over_email_send_rate_limit')).rateLimited).toBe(true);
    expect(normalizeAuthError(new Error('otp_expired')).expiredSession).toBe(true);
  });
});
