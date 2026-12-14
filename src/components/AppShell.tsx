import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  CheckSquare,
  Compass,
  Flame,
  HelpCircle,
  LayoutGrid,
  LogOut,
  MessageSquarePlus,
  Moon,
  MoonStar,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
  Target,
  Timer,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { RoutePath } from '../types/rewind';
import { GlobalQuickAddBar } from './GlobalQuickAddBar';
import { Logo } from './Logo';

interface AppShellProps {
  route: RoutePath;
  theme: 'light' | 'dark';
  isOnline: boolean;
  syncStatus?: 'offline' | 'syncing' | 'synced';
  pendingSyncCount: number;
  userName?: string;
  activeTaskCount?: number;
  onNavigate: (route: RoutePath) => void;
  onToggleTheme: () => void;
  onOpenQuickAdd: () => void;
  onCreateTasks: (
    items: {
      title: string;
      notes: string;
      urgent: boolean;
      important: boolean;
      dueAt: string | null;
      estimateMin: number;
    }[]
  ) => void;
  onOpenFeedback: () => void;
  onLogout?: () => void;
  children: React.ReactNode;
}

const PRIMARY_NAV: { route: RoutePath; label: string; icon: typeof CheckSquare }[] = [
  { route: '/today', label: 'Today', icon: CheckSquare },
  { route: '/matrix', label: 'Matrix', icon: LayoutGrid },
  { route: '/plan', label: 'Plan', icon: CalendarClock },
  { route: '/focus', label: 'Focus', icon: Timer },
];

const TRACKING_NAV: { route: RoutePath; label: string; icon: typeof CheckSquare }[] = [
  { route: '/habits', label: 'Habits', icon: Flame },
  { route: '/review', label: 'Review', icon: MoonStar },
  { route: '/week', label: 'Week', icon: BarChart3 },
  { route: '/insights', label: 'Insights', icon: Compass },
  { route: '/goals', label: 'Goals', icon: Target },
  { route: '/syllabus', label: 'Syllabus', icon: BookOpen },
  { route: '/groups', label: 'Groups', icon: Users },
];

const MORE_ITEMS: { route: RoutePath; label: string; icon: typeof CheckSquare }[] = [
  { route: '/syllabus', label: 'Syllabus', icon: BookOpen },
  { route: '/groups', label: 'Groups', icon: Users },
  { route: '/plan', label: 'Plan', icon: CalendarClock },
  { route: '/habits', label: 'Habits', icon: Flame },
  { route: '/week', label: 'Week', icon: BarChart3 },
  { route: '/insights', label: 'Insights', icon: Compass },
  { route: '/goals', label: 'Goals', icon: Target },
  { route: '/settings', label: 'Settings', icon: Settings },
  { route: '/help', label: 'Help', icon: HelpCircle },
];

const MORE_ROUTES = new Set<RoutePath>([...MORE_ITEMS.map((item) => item.route), '/changelog']);

function getInitials(name?: string): string {
  const cleaned = (name || '').trim();
  if (!cleaned) return 'U';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function AppShell({
  route,
  theme,
  isOnline,
  syncStatus = 'synced',
  pendingSyncCount,
  userName,
  activeTaskCount = 0,
  onNavigate,
  onToggleTheme,
  onOpenQuickAdd,
  onCreateTasks,
  onOpenFeedback,
  onLogout,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEscapeKey(moreOpen, () => setMoreOpen(false));
  useBodyScrollLock(moreOpen);

  // Global keyboard shortcuts: N = new task, 1-4 = jump to matrix
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (isTyping) return;

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        onOpenQuickAdd();
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        onNavigate('/matrix');
        window.dispatchEvent(new CustomEvent('rewind:focus-quadrant', { detail: `Q${e.key}` }));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onNavigate, onOpenQuickAdd]);

  const initials = getInitials(userName);
  const currentPageLabel =
    [...PRIMARY_NAV, ...TRACKING_NAV, ...MORE_ITEMS].find((item) => item.route === route)?.label ??
    (route === '/changelog' ? 'Changelog' : 'Rewind');
  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const renderSidebarButton = (
    item: { route: RoutePath; label: string; icon: typeof CheckSquare },
    badgeCount?: number
  ) => {
    const Icon = item.icon;
    const active = route === item.route;
    return (
      <button
        key={item.route}
        type="button"
        onClick={() => onNavigate(item.route)}
        title={sidebarCollapsed ? item.label : undefined}
        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-[14px] text-sm font-semibold transition-colors min-h-[44px] focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${
          active
            ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)] shadow-xs'
            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <Icon size={17} className="shrink-0" strokeWidth={1.9} />
          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
        </span>
        {!sidebarCollapsed && typeof badgeCount === 'number' && badgeCount > 0 && (
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
              active
                ? 'bg-[var(--lavender-bg)] text-[var(--lavender-card-ink)]'
                : 'bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)]'
            }`}
          >
            {badgeCount}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex overflow-x-clip lg:p-4 lg:gap-4">
      {/* Desktop & Laptop Floating Bento Sidebar Island */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 z-[var(--z-header)] bento-panel sticky top-4 h-[calc(100dvh-2rem)] transition-all duration-150 ${
          sidebarCollapsed ? 'w-20' : 'w-[232px]'
        }`}
      >
        <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-2">
          <Logo
            variant={sidebarCollapsed ? 'mark' : 'lockup'}
            size="md"
            isAuthenticated
            onNavigate={onNavigate}
          />
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="min-w-[44px] min-h-[44px] rounded-[12px] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
          >
            {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        <nav className="flex-1 px-3 py-1 space-y-1 overflow-y-auto" aria-label="Main workspace navigation">
          <div className="space-y-1">
            {PRIMARY_NAV.map((item) =>
              renderSidebarButton(item, item.route === '/today' ? activeTaskCount : undefined)
            )}
          </div>

          <div className="my-2.5 border-t border-[var(--border-hairline)]/80" />

          <div className="space-y-1">
            {TRACKING_NAV.map((item) => renderSidebarButton(item))}
          </div>
        </nav>

        <div className="p-3 border-t border-[var(--border-hairline)]/80 space-y-1">
          <button
            type="button"
            onClick={() => onNavigate('/settings')}
            title={sidebarCollapsed ? 'Settings' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-[14px] text-sm font-semibold min-h-[44px] transition-colors ${
              route === '/settings'
                ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Settings size={17} className="shrink-0" strokeWidth={1.9} />
            {!sidebarCollapsed && <span>Settings</span>}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/help')}
            title={sidebarCollapsed ? 'Help' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-[14px] text-xs font-semibold min-h-[44px] transition-colors ${
              route === '/help'
                ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <HelpCircle size={16} className="shrink-0" strokeWidth={1.9} />
            {!sidebarCollapsed && <span>Help</span>}
          </button>

          <button
            type="button"
            onClick={onOpenFeedback}
            title={sidebarCollapsed ? 'Feedback' : undefined}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-[14px] text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] min-h-[44px] transition-colors"
          >
            <MessageSquarePlus size={16} className="shrink-0" strokeWidth={1.9} />
            {!sidebarCollapsed && <span>Feedback</span>}
          </button>

          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              title={sidebarCollapsed ? 'Sign out' : undefined}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-[14px] text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] min-h-[44px] transition-colors"
            >
              <LogOut size={16} className="shrink-0" strokeWidth={1.9} />
              {!sidebarCollapsed && <span>Sign out</span>}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] lg:pb-6">
        {/* Top Floating Utility Strip: aligned left, horizontal center, right & vertically centered */}
        <header className="sticky top-2 sm:top-3 lg:top-4 z-[var(--z-header)] w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-0 mt-2 sm:mt-3 lg:mt-0">
          <div className="bento-panel w-full min-h-[64px] px-3 sm:px-4 pt-[calc(0.625rem+env(safe-area-inset-top,0px))] pb-2.5 rounded-[22px] flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center gap-2 sm:gap-3">
            {/* Left: Logo on mobile/tablet, Page + Date badge on desktop */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 lg:justify-self-start">
              <div className="hidden sm:inline-flex lg:hidden shrink-0">
                <Logo variant="lockup" size="sm" isAuthenticated onNavigate={onNavigate} />
              </div>
              <div className="inline-flex sm:hidden shrink-0">
                <Logo variant="mark" size="sm" isAuthenticated onNavigate={onNavigate} />
              </div>

              <div className="hidden lg:inline-flex items-center gap-2 h-11 px-3.5 rounded-[14px] bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs font-semibold leading-none whitespace-nowrap">
                <span className="text-[var(--ink-primary)] font-bold">{currentPageLabel}</span>
                <span aria-hidden="true" className="text-[var(--ink-muted)]">·</span>
                <span className="text-[var(--ink-secondary)] tabular-nums">{todayLabel}</span>
              </div>
            </div>

            {/* Horizontal Center (Desktop): Sync status pill centered */}
            <div className="hidden lg:flex items-center justify-center lg:justify-self-center">
              {!isOnline ? (
                <span
                  role="status"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-[var(--q3-bg)] border border-[var(--q3-border)] text-[var(--q3-ink)] text-xs font-semibold leading-none"
                >
                  <WifiOff size={13} aria-hidden="true" />
                  <span>Offline. Will sync.</span>
                  {pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
                </span>
              ) : syncStatus === 'syncing' ? (
                <span
                  role="status"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)] text-xs font-semibold leading-none"
                >
                  Syncing
                </span>
              ) : (
                <span
                  role="status"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-full bg-[var(--success-bg)] text-[var(--success-ink)] text-xs font-semibold leading-none"
                >
                  Synced
                </span>
              )}
            </div>

            {/* Right: Mobile/tablet status + Theme toggle + Profile + Quick Add */}
            <div className="flex items-center justify-end lg:justify-self-end gap-2 shrink-0">
              {!isOnline ? (
                <span
                  role="status"
                  className="lg:hidden inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-full bg-[var(--q3-bg)] text-[var(--q3-ink)] text-xs font-semibold leading-none"
                >
                  <WifiOff size={13} aria-hidden="true" />
                  <span className="hidden sm:inline">Offline. Will sync.</span>
                  {pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
                </span>
              ) : syncStatus === 'syncing' ? (
                <span
                  role="status"
                  className="lg:hidden hidden md:inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-full bg-[var(--pill-todo-bg)] text-[var(--pill-todo-ink)] text-xs font-semibold leading-none"
                >
                  Syncing
                </span>
              ) : null}

              {/* Theme toggle inside reference soft lavender squircle */}
              <button
                type="button"
                onClick={onToggleTheme}
                title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="min-w-[44px] min-h-[44px] h-11 w-11 rounded-[14px] bg-[var(--brand-primary-soft)] text-[var(--brand-accent-ink)] hover:brightness-95 flex items-center justify-center transition-all shrink-0"
              >
                {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
              </button>

              {/* User Profile Pill (real initials & display name, navigates to Settings) */}
              {userName && (
                <button
                  type="button"
                  onClick={() => onNavigate('/settings')}
                  aria-label="Open profile settings"
                  className="hidden md:inline-flex items-center gap-2 pl-1.5 pr-3.5 py-1 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--brand-primary)]/40 min-h-[44px] h-11 transition-colors shrink-0"
                >
                  <span className="w-8 h-8 rounded-full bg-[var(--mint-bg)] text-[var(--mint-ink)] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums leading-none">
                    {initials}
                  </span>
                  <span className="text-left leading-none max-w-[128px]">
                    <span className="block text-xs font-bold text-[var(--ink-primary)] truncate">
                      {userName}
                    </span>
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenQuickAdd}
                title="Quick Add"
                aria-label="Quick Add"
                className="sm:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] h-11 w-11 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] shrink-0 transition-colors"
              >
                <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="hidden sm:inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] text-sm font-semibold whitespace-nowrap shrink-0 min-h-[44px] h-11 leading-none transition-colors"
              >
                <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
                Quick Add
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-0 pt-4 sm:pt-5 min-w-0">
          <GlobalQuickAddBar
            onCreateTasks={onCreateTasks}
            onOpenDetailedModal={onOpenQuickAdd}
          />
          {children}
        </main>
      </div>

      {/* Tablet & Mobile Bottom Floating Dock (5 tabs + centered + button, >=44px targets down to 280px) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-[var(--z-tabbar)] bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-hairline)] shadow-[0_-4px_20px_rgba(17,24,39,0.06)] px-1 pb-[env(safe-area-inset-bottom,0px)]"
        aria-label="Mobile and tablet navigation"
      >
        <div className="max-w-lg mx-auto h-15 grid grid-cols-6 items-center gap-0">
          {(
            [
              { route: '/today', label: 'Today', icon: CheckSquare },
              { route: '/matrix', label: 'Matrix', icon: LayoutGrid },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = route === item.route && !moreOpen;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onNavigate(item.route);
                }}
                className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center rounded-[12px] transition-colors ${
                  active ? 'text-[var(--ink-primary)] font-bold' : 'text-[var(--ink-muted)]'
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.3 : 1.8} />
                <span className="text-[10px] mt-0.5 leading-none">{item.label}</span>
              </button>
            );
          })}

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenQuickAdd}
              aria-label="Add task"
              className="min-w-[44px] min-h-[44px] w-11 h-11 rounded-[14px] bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-[var(--brand-primary-ink)] shadow-sm flex items-center justify-center transition-colors"
            >
              <Plus size={20} strokeWidth={2.5} />
            </button>
          </div>

          {(
            [
              { route: '/focus', label: 'Focus', icon: Timer },
              { route: '/review', label: 'Review', icon: MoonStar },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = route === item.route && !moreOpen;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onNavigate(item.route);
                }}
                className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center rounded-[12px] transition-colors ${
                  active ? 'text-[var(--ink-primary)] font-bold' : 'text-[var(--ink-muted)]'
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.3 : 1.8} />
                <span className="text-[10px] mt-0.5 leading-none">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-expanded={moreOpen}
            aria-controls="mobile-more-sheet"
            className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center rounded-[12px] transition-colors ${
              moreOpen || MORE_ROUTES.has(route)
                ? 'text-[var(--ink-primary)] font-bold'
                : 'text-[var(--ink-muted)]'
            }`}
          >
            <MoreHorizontal size={19} />
            <span className="text-[10px] mt-0.5 leading-none">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile & Tablet "More" Bottom Sheet */}
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[var(--z-modal)] bg-[#18191D]/50 backdrop-blur-xs flex items-end justify-center"
          onClick={() => setMoreOpen(false)}
        >
          <div
            id="mobile-more-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="more-sheet-heading"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[var(--bg-surface)] rounded-t-[24px] border-t border-[var(--border-hairline)] shadow-2xl max-h-[85dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {userName && (
                  <span className="w-8 h-8 rounded-full bg-[var(--mint-bg)] text-[var(--mint-ink)] text-xs font-bold flex items-center justify-center">
                    {initials}
                  </span>
                )}
                <h2 id="more-sheet-heading" className="text-base font-bold text-[var(--ink-primary)]">
                  More views
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] rounded-[14px] flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {MORE_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = route === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      onNavigate(item.route);
                    }}
                    className={`min-h-[48px] px-3 py-2.5 rounded-[14px] border flex items-center gap-2.5 text-sm font-semibold text-left transition-colors ${
                      active
                        ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                        : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-primary)] hover:border-[var(--brand-primary)]'
                    }`}
                  >
                    <Icon size={17} className="shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenFeedback();
                }}
                className="min-h-[48px] px-3 py-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--brand-primary)] text-[var(--ink-primary)] flex items-center gap-2.5 text-sm font-semibold text-left transition-colors"
              >
                <MessageSquarePlus size={17} className="shrink-0" />
                <span className="truncate">Feedback</span>
              </button>

              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onLogout();
                  }}
                  className="min-h-[48px] px-3 py-2.5 rounded-[14px] border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--q1-border)] text-[var(--ink-secondary)] flex items-center gap-2.5 text-sm font-semibold text-left transition-colors"
                >
                  <LogOut size={17} className="shrink-0" />
                  <span className="truncate">Sign out</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
