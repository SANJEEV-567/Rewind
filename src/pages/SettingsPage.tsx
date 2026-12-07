import { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  Mail,
  Printer,
  Shield,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  changeEmailApi,
  changePasswordApi,
  exportUserDataApi,
} from '../lib/apiClient';
import {
  ChangeEmailSchema,
  ChangePasswordSchema,
  DeleteAccountConfirmSchema,
  normalizeAuthError,
} from '../lib/sharedSchemas';
import { getSupabaseBrowserClient } from '../lib/supabaseClient';
import { tasksToCsv } from '../lib/rewindLogic';
import { RewindStoreState, RoutePath } from '../types/rewind';
import { PasswordField, PasswordStrengthHint } from './LoginPage';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'UTC',
];

interface SettingsPageProps {
  state: RewindStoreState;
  onUpdateProfile: (updates: Partial<RewindStoreState['profile']>) => void;
  onDeleteAllData: (confirmation: string) => Promise<void> | void;
  onLogout: () => void;
  onLogoutAll: () => void;
  onEmailUpdated?: (email: string) => void;
  onNavigate: (route: RoutePath) => void;
}

export function SettingsPage({
  state,
  onUpdateProfile,
  onDeleteAllData,
  onLogout,
  onLogoutAll,
  onEmailUpdated,
  onNavigate,
}: SettingsPageProps) {
  const [name, setName] = useState(state.profile.name);
  const [timezone, setTimezone] = useState(state.profile.timezone || 'Asia/Kolkata');
  const [reminderTime, setReminderTime] = useState(state.profile.reviewReminderTime || '21:30');
  const [quietStart, setQuietStart] = useState(state.profile.quietHoursStart || '22:30');
  const [quietEnd, setQuietEnd] = useState(state.profile.quietHoursEnd || '07:00');
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [pushStatus, setPushStatus] = useState('');
  const [deferredInstall, setDeferredInstall] = useState<BeforeInstallPromptEvent | null>(null);

  // Account & Security states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newEmail, setNewEmail] = useState(state.profile.email || '');
  const [emailPassword, setEmailPassword] = useState('');
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailMsg, setEmailMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const supabase = getSupabaseBrowserClient();

  useEffect(() => {
    setName(state.profile.name);
    setTimezone(state.profile.timezone || 'Asia/Kolkata');
    setReminderTime(state.profile.reviewReminderTime || '21:30');
    setQuietStart(state.profile.quietHoursStart || '22:30');
    setQuietEnd(state.profile.quietHoursEnd || '07:00');
  }, [
    state.profile.name,
    state.profile.timezone,
    state.profile.reviewReminderTime,
    state.profile.quietHoursStart,
    state.profile.quietHoursEnd,
  ]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredInstall(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      name: name.trim() || 'Student Planner',
      timezone,
      reviewReminderTime: reminderTime,
      quietHoursStart: quietStart,
      quietHoursEnd: quietEnd,
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  const handleExportCsv = async () => {
    let csv = '';
    try {
      csv = await exportUserDataApi('csv');
    } catch {
      csv = tasksToCsv(state.tasks);
    }
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rewind-tasks.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTogglePush = async () => {
    if (!('Notification' in window)) {
      setPushStatus('Browser notifications are not supported in this environment.');
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      onUpdateProfile({ pushEnabled: !state.profile.pushEnabled });
      setPushStatus(!state.profile.pushEnabled ? 'Reminders enabled.' : 'Reminders paused.');
    } else {
      setPushStatus('Notification permission was declined by the browser.');
    }
  };

  const handleInstallPwa = async () => {
    if (!deferredInstall) return;
    await deferredInstall.prompt();
    await deferredInstall.userChoice;
    setDeferredInstall(null);
  };

  const tzOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = ChangePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword: confirmNewPassword,
    });
    if (!parsed.success) {
      setPwdMsg({ type: 'err', text: parsed.error.issues[0]?.message || 'Check password fields.' });
      return;
    }
    setPwdMsg(null);
    setPwdSaving(true);
    try {
      if (supabase) {
        const email = state.profile.email;
        if (!email) {
          setPwdMsg({ type: 'err', text: 'Signed-in email unavailable. Re-authenticate first.' });
          return;
        }
        const { error: reauthError } = await supabase.auth.signInWithPassword({
          email,
          password: parsed.data.currentPassword,
        });
        if (reauthError) {
          setPwdMsg({ type: 'err', text: 'Current password is incorrect.' });
          return;
        }
        const { error } = await supabase.auth.updateUser({ password: parsed.data.newPassword });
        if (error) {
          setPwdMsg({ type: 'err', text: normalizeAuthError(error).message });
          return;
        }
      } else {
        await changePasswordApi(
          parsed.data.currentPassword,
          parsed.data.newPassword,
          parsed.data.confirmPassword
        );
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwdMsg({ type: 'ok', text: 'Password updated cleanly.' });
    } catch (err) {
      setPwdMsg({ type: 'err', text: normalizeAuthError(err).message });
    } finally {
      setPwdSaving(false);
    }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = ChangeEmailSchema.safeParse({
      newEmail,
      currentPassword: emailPassword || undefined,
    });
    if (!parsed.success) {
      setEmailMsg({ type: 'err', text: parsed.error.issues[0]?.message || 'Enter a valid email.' });
      return;
    }
    if (parsed.data.newEmail === state.profile.email?.toLowerCase()) {
      setEmailMsg({ type: 'err', text: 'Enter a different email address than your current one.' });
      return;
    }
    setEmailMsg(null);
    setEmailSaving(true);
    try {
      if (supabase) {
        if (state.profile.email && emailPassword) {
          const { error: reauthError } = await supabase.auth.signInWithPassword({
            email: state.profile.email,
            password: emailPassword,
          });
          if (reauthError) {
            setEmailMsg({ type: 'err', text: 'Current password is incorrect.' });
            return;
          }
        }
        const { error } = await supabase.auth.updateUser(
          { email: parsed.data.newEmail },
          { emailRedirectTo: `${window.location.origin}/auth/callback` }
        );
        if (error) {
          setEmailMsg({ type: 'err', text: normalizeAuthError(error).message });
          return;
        }
        setEmailPassword('');
        setEmailMsg({
          type: 'ok',
          text: `Confirmation link sent to ${parsed.data.newEmail}. Click it to complete the change.`,
        });
      } else {
        const res = await changeEmailApi(parsed.data.newEmail, emailPassword || undefined);
        setEmailPassword('');
        onEmailUpdated?.(res.email);
        setEmailMsg({ type: 'ok', text: `Email updated to ${res.email}.` });
      }
    } catch (err) {
      setEmailMsg({ type: 'err', text: normalizeAuthError(err).message });
    } finally {
      setEmailSaving(false);
    }
  };

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = DeleteAccountConfirmSchema.safeParse({
      confirmation: deleteConfirmationText,
    });
    if (!parsed.success) {
      setDeleteError(
        parsed.error.issues[0]?.message || 'Type your email address or current password to confirm.'
      );
      return;
    }
    const trimmed = parsed.data.confirmation;
    setDeleteError('');
    setDeletingAccount(true);
    try {
      await onDeleteAllData(trimmed);
      setConfirmDelete(false);
      setDeleteConfirmationText('');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete account.');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Profile, Timezone, Theme, Reminders & Quiet Hours */}
      <section className="lg:col-span-7 print:hidden bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ink-primary)]">Settings &amp; Privacy</h1>
          <p className="text-sm text-[var(--ink-secondary)] mt-1">
            Profile, timezone, theme, reminders, quiet hours, exports, and account deletion.
          </p>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label htmlFor="settings-name" className="block text-sm font-semibold mb-1.5">
              Display Name
            </label>
            <input
              id="settings-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-4 py-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-sm font-semibold mb-1.5">Theme</span>
              <div className="grid grid-cols-2 gap-2">
                {(['light', 'dark'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onUpdateProfile({ theme: t })}
                    className={`py-2.5 rounded-xl border text-xs font-semibold capitalize min-h-[44px] ${
                      state.profile.theme === t
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="settings-timezone" className="block text-sm font-semibold mb-1.5">
                Timezone (for midnight carry-over)
              </label>
              <select
                id="settings-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] min-h-[44px]"
              >
                {tzOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="settings-reminder" className="block text-xs font-semibold mb-1">
                Night Review Reminder
              </label>
              <input
                id="settings-reminder"
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="settings-quiet-start" className="block text-xs font-semibold mb-1">
                Quiet Hours Start
              </label>
              <input
                id="settings-quiet-start"
                type="time"
                value={quietStart}
                onChange={(e) => setQuietStart(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base font-mono-tabular"
              />
            </div>
            <div>
              <label htmlFor="settings-quiet-end" className="block text-xs font-semibold mb-1">
                Quiet Hours End
              </label>
              <input
                id="settings-quiet-end"
                type="time"
                value={quietEnd}
                onChange={(e) => setQuietEnd(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-semibold min-h-[44px]"
            >
              Save Profile
            </button>
            {saved && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--success-ink)]">
                <Check size={15} />
                Saved
              </span>
            )}
          </div>
        </form>

        <div className="pt-5 border-t border-[var(--border-hairline)] space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[var(--ink-primary)]">Browser Reminders</p>
              <p className="text-xs text-[var(--ink-muted)]">
                Evening nudge for your 30-second Night Review (muted during quiet hours).
              </p>
            </div>
            <button
              type="button"
              onClick={handleTogglePush}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold min-h-[44px] shrink-0"
            >
              <Bell size={14} />
              {state.profile.pushEnabled ? 'Enabled' : 'Enable Notifications'}
            </button>
          </div>
          {pushStatus && <p className="text-xs text-[var(--ink-secondary)]">{pushStatus}</p>}
        </div>
      </section>

      {/* Right: Export, Install-as-App Help & Account Deletion */}
      <aside className="lg:col-span-5 print:hidden bg-[var(--bg-surface)] rounded-[16px] border border-[var(--border-hairline)] p-5 sm:p-6 space-y-5">
        <h2 className="text-base font-bold text-[var(--ink-primary)]">Export &amp; App Install</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold min-h-[44px] hover:border-[var(--brand-primary)]"
          >
            <FileSpreadsheet size={15} />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold min-h-[44px] hover:border-[var(--brand-primary)]"
          >
            <Printer size={15} />
            Export PDF
          </button>
        </div>

        {/* Install-as-App Help */}
        <div className="rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
            <Smartphone size={15} className="text-[var(--brand-primary)]" />
            Install REWIND as an App (PWA)
          </div>
          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
            On Chrome/Edge desktop, click the install icon in the address bar. On iOS Safari, tap
            Share → Add to Home Screen. Works offline and syncs on reconnect.
          </p>
          {deferredInstall && (
            <button
              type="button"
              onClick={handleInstallPwa}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] text-xs font-semibold min-h-[44px]"
            >
              Install Now
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
          <button
            type="button"
            onClick={() => onNavigate('/privacy')}
            className="inline-flex items-center gap-1 font-semibold text-[var(--brand-primary)] hover:underline"
          >
            <Shield size={13} />
            Privacy (DPDP)
          </button>
          <button type="button" onClick={() => onNavigate('/terms')} className="text-[var(--ink-secondary)] hover:underline">
            Terms
          </button>
          <button type="button" onClick={() => onNavigate('/help')} className="text-[var(--ink-secondary)] hover:underline">
            Help &amp; FAQ
          </button>
          <button type="button" onClick={() => onNavigate('/changelog')} className="text-[var(--ink-secondary)] hover:underline">
            Changelog
          </button>
        </div>

        <div className="space-y-5 pt-3 border-t border-[var(--border-hairline)]">
          <div>
            <h3 className="text-sm font-bold text-[var(--ink-primary)]">Account &amp; Security</h3>
            <p className="text-xs text-[var(--ink-muted)] mt-0.5">
              Signed in as{' '}
              <span className="font-semibold text-[var(--ink-primary)]">
                {state.profile.email || 'Active account'}
              </span>
            </p>
          </div>

          {/* Change Password */}
          <form onSubmit={handleChangePassword} className="space-y-3 p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
              <KeyRound size={14} className="text-[var(--brand-primary)]" />
              Change Password
            </div>
            <PasswordField
              id="settings-current-password"
              label="Current Password"
              value={currentPassword}
              onChange={setCurrentPassword}
              autoComplete="current-password"
              placeholder="Enter current password"
            />
            <div>
              <PasswordField
                id="settings-new-password"
                label="New Password"
                value={newPassword}
                onChange={setNewPassword}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                describedBy="settings-password-strength"
              />
              <PasswordStrengthHint id="settings-password-strength" password={newPassword} />
            </div>
            <PasswordField
              id="settings-confirm-password"
              label="Confirm New Password"
              value={confirmNewPassword}
              onChange={setConfirmNewPassword}
              autoComplete="new-password"
              placeholder="Re-enter new password"
            />
            {pwdMsg && (
              <p
                role={pwdMsg.type === 'err' ? 'alert' : 'status'}
                className={`text-xs font-medium ${
                  pwdMsg.type === 'err' ? 'text-[var(--q1-ink)]' : 'text-[var(--success-ink)]'
                }`}
              >
                {pwdMsg.text}
              </p>
            )}
            <button
              type="submit"
              disabled={pwdSaving}
              className="px-4 py-2.5 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-60 text-white text-xs font-semibold min-h-[44px]"
            >
              {pwdSaving ? 'Updating...' : 'Update Password'}
            </button>
          </form>

          {/* Change Email */}
          <form onSubmit={handleChangeEmail} className="space-y-3 p-4 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
              <Mail size={14} className="text-[var(--brand-primary)]" />
              Change Email Address
            </div>
            <div>
              <label htmlFor="settings-new-email" className="block text-xs font-semibold mb-1">
                New Email Address
              </label>
              <input
                id="settings-new-email"
                type="email"
                autoComplete="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-base min-h-[44px] focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <PasswordField
              id="settings-email-password"
              label="Current Password"
              value={emailPassword}
              onChange={setEmailPassword}
              autoComplete="current-password"
              placeholder="Confirm with current password"
            />
            {emailMsg && (
              <p
                role={emailMsg.type === 'err' ? 'alert' : 'status'}
                className={`text-xs font-medium ${
                  emailMsg.type === 'err' ? 'text-[var(--q1-ink)]' : 'text-[var(--success-ink)]'
                }`}
              >
                {emailMsg.text}
              </p>
            )}
            <button
              type="submit"
              disabled={emailSaving}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--brand-primary)] disabled:opacity-60 text-xs font-semibold min-h-[44px]"
            >
              {emailSaving ? 'Saving...' : 'Update Email'}
            </button>
          </form>

          {/* Sessions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onLogout}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] min-h-[44px]"
            >
              <LogOut size={14} />
              Sign Out
            </button>
            <button
              type="button"
              onClick={onLogoutAll}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] text-xs font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] min-h-[44px]"
            >
              <LogOut size={14} />
              Sign Out All Devices
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-hairline)]">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[var(--q1-bg)] border border-[var(--q1-border)] text-[var(--q1-ink)] text-xs font-semibold min-h-[44px]"
            >
              <Trash2 size={15} />
              Delete Account &amp; All Data
            </button>
          ) : (
            <form
              onSubmit={handleConfirmDeleteAccount}
              className="p-4 rounded-xl bg-[var(--q1-bg)] border border-[var(--q1-border)] space-y-3"
            >
              <p className="text-xs font-semibold text-[var(--q1-ink)]">
                This permanently erases all tasks, habits, sleep logs, goals, reviews, and focus logs.
              </p>
              <div>
                <label htmlFor="delete-account-confirm" className="block text-xs font-semibold mb-1 text-[var(--q1-ink)]">
                  Type your email ({state.profile.email || 'account email'}) or current password to confirm
                </label>
                <input
                  id="delete-account-confirm"
                  type="text"
                  required
                  value={deleteConfirmationText}
                  onChange={(e) => setDeleteConfirmationText(e.target.value)}
                  placeholder={state.profile.email || 'Enter email or password'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--q1-border)] bg-[var(--bg-surface)] text-base min-h-[44px]"
                />
              </div>
              {deleteError && (
                <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-300">
                  {deleteError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={deletingAccount || !deleteConfirmationText.trim()}
                  className="px-4 py-2 rounded-lg bg-red-600 disabled:opacity-60 text-white text-xs font-semibold min-h-[44px]"
                >
                  {deletingAccount ? 'Deleting...' : 'Confirm Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    setDeleteConfirmationText('');
                    setDeleteError('');
                  }}
                  className="px-4 py-2 rounded-lg bg-[var(--bg-surface)] text-xs font-semibold min-h-[44px]"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </aside>

      {/* Printable PDF Export Summary */}
      <section className="hidden print:block col-span-12 space-y-6 text-[#101828]">
        <div className="border-b border-gray-300 pb-3">
          <h1 className="text-2xl font-bold">REWIND Data Export — {state.profile.name}</h1>
          <p className="text-xs text-gray-600">
            Timezone: {state.profile.timezone} · Exported {new Date().toISOString().slice(0, 10)}
          </p>
        </div>

        <div>
          <h2 className="text-lg font-bold mb-2">Tasks ({state.tasks.length})</h2>
          <table className="w-full text-xs border-collapse border border-gray-300">
            <thead>
              <tr className="bg-gray-100 text-left">
                <th className="p-2 border border-gray-300">Title</th>
                <th className="p-2 border border-gray-300">Quadrant</th>
                <th className="p-2 border border-gray-300">Status</th>
                <th className="p-2 border border-gray-300">Est. Min</th>
                <th className="p-2 border border-gray-300">Carried</th>
              </tr>
            </thead>
            <tbody>
              {state.tasks.map((t) => (
                <tr key={t.id}>
                  <td className="p-2 border border-gray-300">{t.title}</td>
                  <td className="p-2 border border-gray-300">{t.quadrant}</td>
                  <td className="p-2 border border-gray-300">{t.status}</td>
                  <td className="p-2 border border-gray-300">{t.estimateMin}m</td>
                  <td className="p-2 border border-gray-300">{t.carriedCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div>
          <h2 className="text-lg font-bold mb-2">Habits ({state.habits.length})</h2>
          <ul className="list-disc pl-5 text-xs space-y-1">
            {state.habits.map((h) => (
              <li key={h.id}>
                {h.name} (Target: {h.targetPerDay}/day)
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="text-lg font-bold mb-2">Night Reviews ({state.reviews.length})</h2>
          <ul className="space-y-2 text-xs">
            {state.reviews.map((r) => (
              <li key={r.id} className="border border-gray-200 p-2 rounded">
                <strong>{r.date}</strong> · Mood: {r.mood}/5 · Energy: {r.energy ?? 3}/5 — Went well:{' '}
                {r.wentWell || '—'} | Fix: {r.fix || '—'}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
