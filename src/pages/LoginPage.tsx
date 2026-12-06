import { useState } from 'react';
import { ArrowLeft, Lock, Mail, User } from 'lucide-react';
import { loginWithPasswordApi, signupWithPasswordApi } from '../lib/apiClient';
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
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(currentEmail || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const supabase = getSupabaseBrowserClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail.includes('@')) {
      setErrorMsg('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }

    setErrorMsg('');
    setInfoMsg('');
    setLoading(true);
    try {
      if (supabase) {
        if (mode === 'signup') {
          const { data, error } = await supabase.auth.signUp({
            email: trimmedEmail,
            password,
            options: {
              data: name.trim() ? { full_name: name.trim() } : undefined,
              emailRedirectTo: `${window.location.origin}${redirectTo}`,
            },
          });
          if (error) {
            setErrorMsg(error.message);
            return;
          }
          if (data.user && !data.session) {
            setInfoMsg('Account created. Check your email to confirm your address, then sign in.');
            setMode('login');
            return;
          }
        } else {
          const { error } = await supabase.auth.signInWithPassword({
            email: trimmedEmail,
            password,
          });
          if (error) {
            setErrorMsg(error.message);
            return;
          }
        }
      } else if (mode === 'signup') {
        await signupWithPasswordApi(trimmedEmail, password, name.trim() || undefined);
      } else {
        await loginWithPasswordApi(trimmedEmail, password);
      }

      await onAuthComplete();
      onNavigate(mode === 'signup' ? '/welcome' : redirectTo);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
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
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">
            {mode === 'login' ? 'Sign in to REWIND' : 'Create your REWIND account'}
          </h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Sync tasks, forgiving habit streaks, and nightly reviews across devices.
          </p>
        </div>

        {/* Mode Switcher: Sign In / Create Account */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg('');
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all min-h-[38px] ${
              mode === 'login'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMsg('');
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-all min-h-[38px] ${
              mode === 'signup'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            Create Account
          </button>
        </div>

        {notice && (
          <div className="p-3 rounded-xl bg-[var(--q3-bg)] border border-[var(--q3-border)] text-xs font-medium text-[var(--q3-ink)]">
            {notice}
          </div>
        )}

        {infoMsg && (
          <div className="p-3 rounded-xl bg-[var(--success-bg)] border border-emerald-300/60 dark:border-emerald-800/60 text-xs font-medium text-[var(--success-ink)]">
            {infoMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="login-name" className="block text-sm font-semibold mb-1.5">
                Display Name (optional)
              </label>
              <div className="relative">
                <User
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
                />
                <input
                  id="login-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>
            </div>
          )}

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
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@university.edu"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-semibold mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
              />
              <input
                id="login-password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
          </div>

          {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-white text-sm font-semibold min-h-[46px]"
          >
            {loading
              ? mode === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
