import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  CalendarClock,
  CheckSquare,
  Compass,
  Flame,
  HelpCircle,
  LayoutGrid,
  MessageSquarePlus,
  Moon,
  MoonStar,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sun,
  Target,
  Timer,
  WifiOff,
} from 'lucide-react';
import { RoutePath } from '../types/rewind';
import { GlobalQuickAddBar } from './GlobalQuickAddBar';

interface AppShellProps {
  route: RoutePath;
  theme: 'light' | 'dark';
  searchQuery: string;
  isOnline: boolean;
  pendingSyncCount: number;
  onNavigate: (route: RoutePath) => void;
  onSearchChange: (value: string) => void;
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
  children: React.ReactNode;
}

const NAV_ITEMS: { route: RoutePath; label: string; icon: typeof CheckSquare }[] = [
  { route: '/today', label: 'Today', icon: CheckSquare },
  { route: '/matrix', label: 'Matrix', icon: LayoutGrid },
  { route: '/plan', label: 'Planner', icon: CalendarClock },
  { route: '/focus', label: 'Focus', icon: Timer },
  { route: '/habits', label: 'Habits', icon: Flame },
  { route: '/review', label: 'Review', icon: MoonStar },
  { route: '/week', label: 'Week', icon: BarChart3 },
  { route: '/insights', label: 'Insights', icon: Compass },
  { route: '/goals', label: 'Goals', icon: Target },
  { route: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  route,
  theme,
  searchQuery,
  isOnline,
  pendingSyncCount,
  onNavigate,
  onSearchChange,
  onToggleTheme,
  onOpenQuickAdd,
  onCreateTasks,
  onOpenFeedback,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Global keyboard shortcuts: N = new task, / = focus search, 1-4 = jump to matrix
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
      } else if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        onNavigate('/matrix');
        window.dispatchEvent(new CustomEvent('rewind:focus-quadrant', { detail: `Q${e.key}` }));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onNavigate, onOpenQuickAdd]);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex">
      {/* Desktop & Laptop Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] sticky top-0 h-screen transition-all duration-150 ${
          sidebarCollapsed ? 'w-20' : 'w-60'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-base font-extrabold tracking-tight text-[var(--ink-primary)] whitespace-nowrap overflow-hidden focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] rounded-lg"
          >
            {sidebarCollapsed ? 'RW' : 'REWIND'}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Main workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold transition-colors min-h-[42px] focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${
                  active
                    ? 'bg-[var(--brand-primary)] text-white shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <Icon size={17} className="shrink-0" />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border-hairline)] space-y-1">
          <button
            type="button"
            onClick={() => onNavigate('/help')}
            title={sidebarCollapsed ? 'Help & FAQ' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold min-h-[40px] ${
              route === '/help'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <HelpCircle size={17} className="shrink-0" />
            {!sidebarCollapsed && <span>Help &amp; FAQ</span>}
          </button>

          <button
            type="button"
            onClick={onOpenFeedback}
            title={sidebarCollapsed ? 'Send Feedback' : undefined}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] min-h-[40px]"
          >
            <MessageSquarePlus size={17} className="shrink-0" />
            {!sidebarCollapsed && <span>Feedback / Bug</span>}
          </button>

          {!sidebarCollapsed && (
            <div className="px-3 pt-2 text-[11px] text-[var(--ink-muted)] space-y-0.5">
              <p className="font-semibold text-[var(--ink-secondary)]">Shortcuts</p>
              <p>N: New · /: Search · 1–4: Q1–Q4</p>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-8">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[var(--bg-surface)]/90 backdrop-blur-md border-b border-[var(--border-hairline)] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="lg:hidden text-sm sm:text-base font-extrabold tracking-tight text-[var(--ink-primary)] whitespace-nowrap shrink-0"
            >
              REWIND
            </button>

            <div className="relative max-w-sm w-full min-w-0">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] pointer-events-none"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search (/)..."
                aria-label="Search tasks"
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--brand-primary)] min-h-[40px]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-[var(--q3-bg)] text-[var(--q3-ink)] text-xs font-semibold">
                <WifiOff size={13} />
                <span className="hidden sm:inline">Offline</span>
                {pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
              </span>
            )}

            {/* Tablet & Mobile direct access to Focus, Review, Insights, Goals & Settings */}
            {(
              [
                { route: '/focus', label: 'Focus Timer', icon: Timer },
                { route: '/review', label: 'Night Review', icon: MoonStar },
                { route: '/insights', label: 'Insights', icon: Compass },
                { route: '/settings', label: 'Settings', icon: Settings },
              ] as const
            ).map((btn) => {
              const Icon = btn.icon;
              const active = route === btn.route;
              return (
                <button
                  key={btn.route}
                  type="button"
                  onClick={() => onNavigate(btn.route)}
                  aria-label={btn.label}
                  className={`lg:hidden min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] rounded-xl border flex items-center justify-center transition-colors ${
                    active
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]'
                  }`}
                >
                  <Icon size={16} />
                </button>
              );
            })}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center transition-colors"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white text-sm font-semibold whitespace-nowrap shrink-0 min-h-[44px] transition-colors"
            >
              <Plus size={16} strokeWidth={2.5} />
              Quick Add
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 pt-5 sm:pt-7">
          <GlobalQuickAddBar
            onCreateTasks={onCreateTasks}
            onOpenDetailedModal={onOpenQuickAdd}
          />
          {children}
        </main>
      </div>

      {/* Tablet & Mobile Bottom Tab Bar (>=44px targets) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-hairline)] px-2"
        aria-label="Mobile and tablet navigation"
      >
        <div className="max-w-lg mx-auto h-full grid grid-cols-5 items-center">
          {(
            [
              { route: '/today', label: 'Today', icon: CheckSquare },
              { route: '/matrix', label: 'Matrix', icon: LayoutGrid },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl ${
                  active ? 'text-[var(--brand-primary)] font-semibold' : 'text-[var(--ink-muted)]'
                }`}
              >
                <Icon size={20} />
                <span className="text-[11px] mt-0.5">{item.label}</span>
              </button>
            );
          })}

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenQuickAdd}
              aria-label="Add task"
              className="-mt-4 w-12 h-12 rounded-full bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white shadow-lg flex items-center justify-center"
            >
              <Plus size={22} strokeWidth={2.5} />
            </button>
          </div>

          {(
            [
              { route: '/plan', label: 'Plan', icon: CalendarClock },
              { route: '/week', label: 'Week', icon: BarChart3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = route === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className={`min-h-[44px] flex flex-col items-center justify-center rounded-xl ${
                  active ? 'text-[var(--brand-primary)] font-semibold' : 'text-[var(--ink-muted)]'
                }`}
              >
                <Icon size={20} />
                <span className="text-[11px] mt-0.5">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
