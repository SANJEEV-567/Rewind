import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  RefreshCw,
  User,
} from 'lucide-react';
import {
  forgotPasswordApi,
  loginWithPasswordApi,
  resendConfirmationApi,
  signupWithPasswordApi,
} from '../lib/apiClient';
import {
  AuthForgotPasswordSchema,
  AuthPasswordLoginSchema,
  AuthResetPasswordSchema,
  AuthSignupFormSchema,
  evaluatePasswordStrength,
  normalizeAuthError,
} from '../lib/sharedSchemas';
import { getSupabaseBrowserClient, getTurnstileSiteKey } from '../lib/supabaseClient';
import { Logo } from '../components/Logo';
import { RoutePath, RoutePathSchema } from '../types/rewind';

interface AuthShellProps {
  title: string;
  subtitle: string;
  onNavigate: (route: RoutePath) => void;
  children: React.ReactNode;
}

function AuthShell({ title, subtitle, onNavigate, children }: AuthShellProps) {
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Desktop value statement */}
        <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bento-panel p-7 space-y-6">
          <div className="space-y-4">
            <Logo variant="lockup" size="md" onNavigate={onNavigate} />
            <h2 className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] leading-snug">
              Stop firefighting. Start planning.
            </h2>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              Sort your day into Q1–Q4, cap crisis work to 3 Do-Now tasks, protect deep Q2 blocks,
              and close with a 30-second Night Review.
            </p>
          </div>

          <ul className="space-y-2.5 text-xs text-[var(--ink-secondary)]">
            <li className="flex items-start gap-2">
              <CheckCircle2 size={15} className="text-[var(--brand-accent-ink)] shrink-0 mt-0.5" />
              <span>Overdue items roll forward gently — never labeled failed.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={15} className="text-[var(--brand-accent-ink)] shrink-0 mt-0.5" />
              <span>Forgiving habit streaks pause on one missed day instead of zeroing.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 size={15} className="text-[var(--brand-accent-ink)] shrink-0 mt-0.5" />
              <span>Only you can see your data.</span>
            </li>
          </ul>
        </aside>

        {/* Auth Card */}
        <section className="lg:col-span-7 w-full max-w-md mx-auto bento-panel p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] min-h-[44px] px-1 -ml-1 rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]"
            >
              <ArrowLeft size={15} />
              Back to Home
            </button>
            <div className="lg:hidden">
              <Logo variant="lockup" size="sm" onNavigate={onNavigate} />
            </div>
          </div>

          <div>
            <h1 className="text-2xl font-bold text-[var(--ink-primary)]">{title}</h1>
            <p className="text-sm text-[var(--ink-secondary)] mt-1">{subtitle}</p>
          </div>

          {children}
        </section>
      </div>
    </div>
  );
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: 'current-password' | 'new-password';
  placeholder: string;
  minLength?: number;
  describedBy?: string;
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  minLength = 8,
  describedBy,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold mb-1.5 text-[var(--ink-primary)]">
        {label}
      </label>
      <div className="relative flex items-center">
        <Lock
          size={16}
          aria-hidden="true"
          className="absolute left-3.5 text-[var(--ink-muted)] pointer-events-none"
        />
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          minLength={minLength}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-describedby={describedBy}
          className="w-full pl-10 pr-12 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] min-h-[44px] focus:outline-none focus:border-[var(--brand-primary)]"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="absolute right-0.5 inline-flex items-center justify-center w-11 h-11 rounded-lg text-[var(--ink-muted)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)]"
        >
          {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export function PasswordStrengthHint({ password, id }: { password: string; id: string }) {
  const result = evaluatePasswordStrength(password);
  const barColors = [
    'bg-red-500',
    'bg-amber-500',
    'bg-blue-500',
    'bg-emerald-500',
  ];

  return (
    <div id={id} className="space-y-1.5 pt-1" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3].map((step) => (
          <div
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              password.length > 0 && step <= result.score
                ? barColors[result.score]
                : 'bg-[var(--border-hairline)]'
            }`}
          />
        ))}
      </div>
      <p className="text-xs text-[var(--ink-secondary)]">
        <span className="font-semibold text-[var(--ink-primary)]">
          Strength: {password.length === 0 ? 'Minimum 8 characters' : result.label}
        </span>{' '}
        — {result.hint}
      </p>
    </div>
  );
}

function FormErrorBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--q1-bg)] border border-[var(--q1-border)] text-xs font-medium text-[var(--q1-ink)]"
    >
      <AlertCircle size={15} aria-hidden="true" className="shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}

function FormInfoBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--success-bg)] border border-emerald-300/60 dark:border-emerald-800/60 text-xs font-medium text-[var(--success-ink)]"
    >
      <CheckCircle2 size={15} aria-hidden="true" className="shrink-0 mt-0.5" />
      <span>{message}</span>
    </div>
  );
}

function useResendCooldown(initialSeconds = 0) {
  const [seconds, setSeconds] = useState(initialSeconds);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = window.setInterval(() => {
      setSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [seconds]);

  return { cooldown: seconds, startCooldown: (sec = 60) => setSeconds(sec) };
}

interface TurnstileWidgetProps {
  onToken: (token: string) => void;
}

function TurnstileWidget({ onToken }: TurnstileWidgetProps) {
  const siteKey = getTurnstileSiteKey();
  useEffect(() => {
    if (!siteKey) return;
    const win = window as unknown as {
      onRewindTurnstile?: (t: string) => void;
    };
    win.onRewindTurnstile = onToken;
    const existing = document.querySelector('script[data-turnstile="true"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      script.async = true;
      script.defer = true;
      script.dataset.turnstile = 'true';
      document.head.appendChild(script);
    }
  }, [siteKey, onToken]);

  if (!siteKey) return null;
  return (
    <div
      className="cf-turnstile"
      data-sitekey={siteKey}
      data-callback="onRewindTurnstile"
    />
  );
}

interface LoginPageProps {
  currentEmail?: string;
  notice?: string;
  redirectTo?: RoutePath;
  onAuthComplete: () => Promise<void> | void;
  onNavigate: (route: RoutePath) => void;
}

export function LoginPage({
  currentEmail,
  notice,
  redirectTo = '/today',
  onAuthComplete,
  onNavigate,
}: LoginPageProps) {
  const [email, setEmail] = useState(currentEmail || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [resending, setResending] = useState(false);
  const { cooldown, startCooldown } = useResendCooldown(0);

  const supabase = getSupabaseBrowserClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = AuthPasswordLoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Enter a valid email and password.');
      return;
    }

    setErrorMsg('');
    setInfoMsg('');
    setNeedsConfirmation(false);
    setLoading(true);
    try {
      if (supabase) {
        const { error } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (error) {
          const normalized = normalizeAuthError(error);
          setErrorMsg(normalized.message);
          setNeedsConfirmation(Boolean(normalized.unconfirmed));
          return;
        }
      } else {
        await loginWithPasswordApi(parsed.data.email, parsed.data.password);
      }

      await onAuthComplete();
      const target =
        redirectTo === '/login' || redirectTo === '/signup' ? '/today' : redirectTo;
      onNavigate(target);
    } catch (err) {
      const normalized = normalizeAuthError(err);
      setErrorMsg(normalized.message);
      setNeedsConfirmation(Boolean(normalized.unconfirmed));
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || cooldown > 0 || resending) return;
    setResending(true);
    setErrorMsg('');
    try {
      if (supabase) {
        await supabase.auth.resend({
          type: 'signup',
          email: trimmedEmail,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
      } else {
        await resendConfirmationApi(trimmedEmail);
      }
      setInfoMsg('If that account needs confirmation, we sent a fresh link to your inbox.');
      startCooldown(60);
    } catch (err) {
      setErrorMsg(normalizeAuthError(err).message);
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthShell
      title="Log in to REWIND"
      subtitle="Continue your Q1–Q4 daily plan, habit streaks, and Night Review."
      onNavigate={onNavigate}
    >
      {notice && (
        <div
          role="status"
          className="p-3 rounded-xl bg-[var(--q3-bg)] border border-[var(--q3-border)] text-xs font-medium text-[var(--q3-ink)]"
        >
          {notice}
        </div>
      )}

      <FormInfoBanner message={infoMsg} />
      <FormErrorBanner message={errorMsg} />

      {needsConfirmation && (
        <button
          type="button"
          disabled={cooldown > 0 || resending}
          onClick={() => void handleResendConfirmation()}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--brand-accent-ink)] min-h-[44px] disabled:opacity-60"
        >
          <RefreshCw size={14} aria-hidden="true" />
          {cooldown > 0
            ? `Resend confirmation email (${cooldown}s)`
            : resending
              ? 'Sending confirmation...'
              : 'Resend confirmation email'}
        </button>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="login-email" className="block text-sm font-semibold mb-1.5">
            Email Address
          </label>
          <div className="relative flex items-center">
            <Mail
              size={16}
              aria-hidden="true"
              className="absolute left-3.5 text-[var(--ink-muted)] pointer-events-none"
            />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@university.edu"
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base min-h-[44px] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>
        </div>

        <PasswordField
          id="login-password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          placeholder="Enter your password"
        />

        <div className="flex items-center justify-between text-xs pt-0.5">
          <button
            type="button"
            onClick={() => onNavigate('/forgot-password')}
            className="font-semibold text-[var(--brand-accent-ink)] hover:underline min-w-[44px] min-h-[44px] px-1 inline-flex items-center justify-center"
          >
            Forgot password?
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/signup')}
            className="font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] min-h-[44px] inline-flex items-center"
          >
            New here? Sign up
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[46px]"
        >
          {loading ? 'Logging in...' : 'Log In'}
        </button>
      </form>
    </AuthShell>
  );
}

interface SignupPageProps {
  onAuthComplete: () => Promise<void> | void;
  onNavigate: (route: RoutePath) => void;
}

export function SignupPage({ onAuthComplete, onNavigate }: SignupPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendInfo, setResendInfo] = useState('');
  const { cooldown, startCooldown } = useResendCooldown(0);

  const supabase = getSupabaseBrowserClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = AuthSignupFormSchema.safeParse({
      name,
      email,
      password,
      confirmPassword,
      turnstileToken: turnstileToken || undefined,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check your signup details.');
      return;
    }

    setErrorMsg('');
    setResendInfo('');
    setLoading(true);
    try {
      if (supabase) {
        const { data, error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: {
            data: { full_name: parsed.data.name },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            captchaToken: parsed.data.turnstileToken,
          },
        });
        if (error) {
          setErrorMsg(normalizeAuthError(error).message);
          return;
        }
        // When email confirmation is ON or email already exists (empty identities), stay neutral
        if (!data.session) {
          setAwaitingConfirmation(true);
          startCooldown(60);
          return;
        }
      } else {
        await signupWithPasswordApi(
          parsed.data.email,
          parsed.data.password,
          parsed.data.name,
          parsed.data.confirmPassword,
          parsed.data.turnstileToken
        );
      }

      await onAuthComplete();
      onNavigate('/welcome');
    } catch (err) {
      setErrorMsg(normalizeAuthError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || cooldown > 0 || resending) return;
    setResending(true);
    setErrorMsg('');
    try {
      if (supabase) {
        await supabase.auth.resend({
          type: 'signup',
          email: trimmedEmail,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
      } else {
        await resendConfirmationApi(trimmedEmail);
      }
      setResendInfo('If your account is awaiting verification, a new confirmation email is on the way.');
      startCooldown(60);
    } catch (err) {
      setErrorMsg(normalizeAuthError(err).message);
    } finally {
      setResending(false);
    }
  };

  if (awaitingConfirmation) {
    return (
      <AuthShell
        title="Check your email to confirm"
        subtitle="We sent a confirmation link so only you can access your planner."
        onNavigate={onNavigate}
      >
        <div className="p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] space-y-2 text-sm text-[var(--ink-secondary)]">
          <p>
            If <strong className="text-[var(--ink-primary)]">{email.trim().toLowerCase()}</strong> is
            ready to register, open the link in your inbox (check spam/promotions if missing).
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            After confirming, you will be guided straight into your 3-step REWIND setup.
          </p>
        </div>

        <FormInfoBanner message={resendInfo} />
        <FormErrorBanner message={errorMsg} />

        <div className="space-y-3">
          <button
            type="button"
            disabled={cooldown > 0 || resending}
            onClick={() => void handleResend()}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-primary)] min-h-[44px] disabled:opacity-60"
          >
            <RefreshCw size={14} aria-hidden="true" />
            {cooldown > 0
              ? `Resend email (${cooldown}s)`
              : resending
                ? 'Sending...'
                : 'Resend email'}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="w-full py-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[44px]"
          >
            Already confirmed? Log in
          </button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create your REWIND account"
      subtitle="30 seconds a day to stop firefighting and start planning."
      onNavigate={onNavigate}
    >
      <FormErrorBanner message={errorMsg} />

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="signup-name" className="block text-sm font-semibold mb-1.5">
            Name
          </label>
          <div className="relative flex items-center">
            <User
              size={16}
              aria-hidden="true"
              className="absolute left-3.5 text-[var(--ink-muted)] pointer-events-none"
            />
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your full name"
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base min-h-[44px] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="signup-email" className="block text-sm font-semibold mb-1.5">
            Email Address
          </label>
          <div className="relative flex items-center">
            <Mail
              size={16}
              aria-hidden="true"
              className="absolute left-3.5 text-[var(--ink-muted)] pointer-events-none"
            />
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@university.edu"
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base min-h-[44px] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>
        </div>

        <div>
          <PasswordField
            id="signup-password"
            label="Password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            placeholder="At least 8 characters (12+ recommended)"
            describedBy="signup-password-strength"
          />
          <PasswordStrengthHint id="signup-password-strength" password={password} />
        </div>

        <PasswordField
          id="signup-confirm-password"
          label="Confirm Password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          autoComplete="new-password"
          placeholder="Re-enter your password"
        />

        <TurnstileWidget onToken={setTurnstileToken} />

        <button
          type="submit"
          disabled={loading}
          className="w-full py-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[46px]"
        >
          {loading ? 'Creating account...' : 'Create Account'}
        </button>

        <p className="text-center text-xs text-[var(--ink-secondary)]">
          Already have an account?{' '}
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="font-semibold text-[var(--brand-accent-ink)] hover:underline min-w-[44px] min-h-[44px] px-1 inline-flex items-center justify-center"
          >
            Log in
          </button>
        </p>
      </form>
    </AuthShell>
  );
}

export function ForgotPasswordPage({ onNavigate }: { onNavigate: (route: RoutePath) => void }) {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { cooldown, startCooldown } = useResendCooldown(0);

  const supabase = getSupabaseBrowserClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = AuthForgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Enter a valid email address.');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      if (supabase) {
        const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
          redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
        });
        if (error && normalizeAuthError(error).rateLimited) {
          setErrorMsg(normalizeAuthError(error).message);
          return;
        }
      } else {
        await forgotPasswordApi(parsed.data.email);
      }
      setSubmitted(true);
      startCooldown(60);
    } catch (err) {
      const normalized = normalizeAuthError(err);
      if (normalized.rateLimited) {
        setErrorMsg(normalized.message);
      } else {
        // Keep response neutral even if network or unknown condition
        setSubmitted(true);
        startCooldown(60);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email to reset your password or set a password on an older account."
      onNavigate={onNavigate}
    >
      <FormErrorBanner message={errorMsg} />

      {submitted && (
        <FormInfoBanner message="If that email exists, we sent a reset link." />
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="forgot-email" className="block text-sm font-semibold mb-1.5">
            Email Address
          </label>
          <div className="relative flex items-center">
            <Mail
              size={16}
              aria-hidden="true"
              className="absolute left-3.5 text-[var(--ink-muted)] pointer-events-none"
            />
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@university.edu"
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base min-h-[44px] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || cooldown > 0}
          className="w-full py-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[46px]"
        >
          {loading
            ? 'Sending reset link...'
            : cooldown > 0
              ? `Wait ${cooldown}s to send again`
              : 'Send Reset Link'}
        </button>

        <div className="text-center">
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] min-h-[44px] inline-flex items-center"
          >
            Back to Log In
          </button>
        </div>
      </form>
    </AuthShell>
  );
}

export function ResetPasswordPage({
  onAuthComplete,
  onNavigate,
}: {
  onAuthComplete: () => Promise<void> | void;
  onNavigate: (route: RoutePath) => void;
}) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingLink, setCheckingLink] = useState(true);
  const [linkExpired, setLinkExpired] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const supabase = getSupabaseBrowserClient();

  useEffect(() => {
    let active = true;
    async function verifyRecoveryState() {
      const search = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const urlErr =
        search.get('error_description') ||
        hashParams.get('error_description') ||
        search.get('error') ||
        hashParams.get('error');

      if (urlErr) {
        if (active) {
          setLinkExpired(true);
          setErrorMsg('This reset link is invalid or has expired. Request a new one below.');
          setCheckingLink(false);
        }
        return;
      }

      if (supabase) {
        const code = search.get('code');
        const tokenHash = search.get('token_hash');
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error && active) {
            setLinkExpired(true);
            setErrorMsg('This reset link has expired or already been used. Request a new one.');
            setCheckingLink(false);
            return;
          }
        } else if (tokenHash) {
          const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });
          if (error && active) {
            setLinkExpired(true);
            setErrorMsg('This reset link has expired or already been used. Request a new one.');
            setCheckingLink(false);
            return;
          }
        }

        const { data } = await supabase.auth.getSession();
        if (!data.session && active) {
          setLinkExpired(true);
          setErrorMsg('Your password reset session is missing or expired. Request a new link.');
        }
      }

      if (active) {
        setCheckingLink(false);
      }
    }

    void verifyRecoveryState();
    return () => {
      active = false;
    };
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = AuthResetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message || 'Check your new password.');
      return;
    }

    setErrorMsg('');
    setLoading(true);
    try {
      if (!supabase) {
        setErrorMsg(
          'Password reset links require Supabase email auth configuration. Request help or sign in with your account.'
        );
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
      if (error) {
        const normalized = normalizeAuthError(error);
        setErrorMsg(normalized.message);
        if (normalized.expiredSession) setLinkExpired(true);
        return;
      }

      setSuccessMsg('Password updated cleanly. Signing you in...');
      await onAuthComplete();
      onNavigate('/today');
    } catch (err) {
      setErrorMsg(normalizeAuthError(err).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Use 8+ characters (12+ recommended). Your existing tasks and streaks stay intact."
      onNavigate={onNavigate}
    >
      {checkingLink ? (
        <div className="py-6 text-sm text-[var(--ink-secondary)]">Verifying your reset link...</div>
      ) : linkExpired ? (
        <div className="space-y-4">
          <FormErrorBanner message={errorMsg} />
          <button
            type="button"
            onClick={() => onNavigate('/forgot-password')}
            className="w-full py-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[46px]"
          >
            Request a New Reset Link
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/login')}
            className="w-full py-2.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold min-h-[44px]"
          >
            Back to Log In
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormInfoBanner message={successMsg} />
          <FormErrorBanner message={errorMsg} />

          <div>
            <PasswordField
              id="reset-new-password"
              label="New Password"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              describedBy="reset-password-strength"
            />
            <PasswordStrengthHint id="reset-password-strength" password={password} />
          </div>

          <PasswordField
            id="reset-confirm-password"
            label="Confirm New Password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
            placeholder="Re-enter your new password"
          />

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-[var(--brand-primary-ink)] text-sm font-semibold min-h-[46px]"
          >
            {loading ? 'Updating password...' : 'Save New Password & Log In'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export function AuthCallbackPage({
  onAuthComplete,
  onNavigate,
}: {
  onAuthComplete: () => Promise<void> | void;
  onNavigate: (route: RoutePath) => void;
}) {
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('Completing verification...');
  const supabase = getSupabaseBrowserClient();

  useEffect(() => {
    let active = true;

    async function handleCallback() {
      const search = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const nextParam = search.get('next');
      const parsedNext = nextParam ? RoutePathSchema.safeParse(nextParam) : null;
      const typeParam = search.get('type') || hashParams.get('type');
      const errDesc =
        search.get('error_description') ||
        hashParams.get('error_description') ||
        search.get('error') ||
        hashParams.get('error');

      if (errDesc) {
        if (active) {
          setErrorMsg('That email link is invalid or expired. Request a fresh link to continue.');
        }
        return;
      }

      if (!supabase) {
        if (active) {
          setErrorMsg('Email callback links require Supabase Auth configuration.');
        }
        return;
      }

      const code = search.get('code');
      const tokenHash = search.get('token_hash');

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          if (active) setErrorMsg(normalizeAuthError(error).message);
          return;
        }
      } else if (tokenHash && typeParam) {
        const otpType =
          typeParam === 'recovery'
            ? 'recovery'
            : typeParam === 'email_change'
              ? 'email_change'
              : 'signup';
        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: otpType,
        });
        if (error) {
          if (active) setErrorMsg(normalizeAuthError(error).message);
          return;
        }
      }

      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        if (active) {
          setErrorMsg('Could not verify session from this link. It may have expired.');
        }
        return;
      }

      if (!active) return;

      if (typeParam === 'recovery' || (parsedNext?.success && parsedNext.data === '/reset-password')) {
        setStatusMsg('Redirecting to reset your password...');
        onNavigate('/reset-password');
        return;
      }

      await onAuthComplete();
      const target =
        parsedNext?.success && parsedNext.data !== '/login' && parsedNext.data !== '/signup'
          ? parsedNext.data
          : '/today';
      onNavigate(target);
    }

    void handleCallback();
    return () => {
      active = false;
    };
  }, [supabase, onAuthComplete, onNavigate]);

  return (
    <AuthShell
      title={errorMsg ? 'Verification link expired' : 'Verifying your account'}
      subtitle={errorMsg ? 'Request a fresh confirmation or password reset link.' : statusMsg}
      onNavigate={onNavigate}
    >
      {errorMsg ? (
        <div className="space-y-4">
          <FormErrorBanner message={errorMsg} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('/forgot-password')}
              className="py-3 px-4 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] text-xs font-semibold min-h-[44px]"
            >
              Reset Password
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="py-3 px-4 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold min-h-[44px]"
            >
              Go to Log In
            </button>
          </div>
        </div>
      ) : (
        <div className="py-6 flex items-center gap-3 text-sm text-[var(--ink-secondary)]">
          <div className="w-5 h-5 rounded-full border-2 border-[var(--brand-primary)] border-t-transparent animate-spin" />
          <span>{statusMsg}</span>
        </div>
      )}
    </AuthShell>
  );
}
