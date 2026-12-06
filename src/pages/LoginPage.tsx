import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { loginDemoSession, loginEmailSession } from '../lib/apiClient';
import { getSupabaseBrowserClient } from '../lib/supabaseClient';
import { RoutePath } from '../types/rewind';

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
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const supabase = getSupabaseBrowserClient();

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes('@')) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    try {
      if (supabase) {
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: `${window.location.origin}${redirectTo}` },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
      }
      setOtpSent(true);
    } catch {
      setErrorMsg('Unable to send verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpCode.trim().length < 4) {
      setErrorMsg('Enter the verification code sent to your email.');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    try {
      if (supabase) {
        const { error } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: otpCode.trim(),
          type: 'email',
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }
      } else {
        await loginEmailSession(email.trim());
      }
      await onAuthComplete();
      onNavigate(redirectTo);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      if (supabase) {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: `${window.location.origin}${redirectTo}` },
        });
        if (error) {
          setErrorMsg(error.message);
          setLoading(false);
        }
        return;
      }

      await loginDemoSession();
      await onAuthComplete();
      onNavigate(redirectTo);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign-in failed.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] min-h-[36px]"
          >
            <ArrowLeft size={15} />
            Back
          </button>
          <span className="text-sm font-extrabold tracking-tight">REWIND</span>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Sign in to REWIND</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Sync tasks, forgiving habit streaks, and nightly reviews across devices.
          </p>
        </div>

        {notice && (
          <div className="p-3 rounded-xl bg-[var(--q3-bg)] border border-[var(--q3-border)] text-xs font-medium text-[var(--q3-ink)]">
            {notice}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={loading}
          className="w-full py-3 px-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-surface)] text-sm font-semibold text-[var(--ink-primary)] flex items-center justify-center gap-2.5 min-h-[46px] transition-colors"
        >
          <CheckCircle2 size={17} className="text-[var(--brand-primary)]" />
          {supabase ? 'Continue with Google' : 'Continue with Google / Demo Workspace'}
        </button>

        <div className="flex items-center gap-3 text-xs text-[var(--ink-muted)]">
          <span className="h-px flex-1 bg-[var(--border-hairline)]" />
          <span>or Email OTP</span>
          <span className="h-px flex-1 bg-[var(--border-hairline)]" />
        </div>

        {!otpSent ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-semibold mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
                />
                <input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@university.edu"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
            </div>

            {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-semibold min-h-[46px]"
            >
              {loading ? 'Sending OTP...' : 'Send One-Time Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label htmlFor="login-otp" className="block text-sm font-semibold mb-1.5">
                Enter code sent to {email}
              </label>
              <input
                id="login-otp"
                type="text"
                inputMode="numeric"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="6-digit code"
                className="w-full px-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm font-mono-tabular focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>

            {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOtpSent(false)}
                className="px-4 py-3 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold"
              >
                Change email
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-3 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-semibold min-h-[46px]"
              >
                {loading ? 'Verifying...' : 'Verify & Enter'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
