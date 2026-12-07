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
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sun,
  Target,
  Timer,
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
  searchQuery: string;
  isOnline: boolean;
  syncStatus?: 'offline' | 'syncing' | 'synced';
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

const MORE_ITEMS: { route: RoutePath; label: string; icon: typeof CheckSquare }[] = [
  { route: '/plan', label: 'Planner', icon: CalendarClock },
  { route: '/habits', label: 'Habits', icon: Flame },
  { route: '/week', label: 'Week', icon: BarChart3 },
  { route: '/insights', label: 'Insights', icon: Compass },
  { route: '/goals', label: 'Goals', icon: Target },
  { route: '/settings', label: 'Settings', icon: Settings },
  { route: '/help', label: 'Help & FAQ', icon: HelpCircle },
];

const MORE_ROUTES = new Set<RoutePath>([...MORE_ITEMS.map((item) => item.route), '/changelog']);

export function AppShell({
  route,
  theme,
  searchQuery,
  isOnline,
  syncStatus = 'synced',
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
  const [moreOpen, setMoreOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEscapeKey(moreOpen, () => setMoreOpen(false));
  useBodyScrollLock(moreOpen);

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
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex overflow-x-clip">
      {/* Desktop & Laptop Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 z-[var(--z-header)] border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] sticky top-0 h-dvh transition-all duration-150 ${
          sidebarCollapsed ? 'w-20' : 'w-60'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--border-hairline)]">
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
            className="min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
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
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold transition-colors min-h-[44px] focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${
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
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold min-h-[44px] ${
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
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] min-h-[44px]"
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
      <div className="flex-1 min-w-0 flex flex-col pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
        {/* Top Bar */}
        <header className="sticky top-0 z-[var(--z-header)] min-h-16 pt-[env(safe-area-inset-top,0px)] bg-[var(--bg-surface)]/95 backdrop-blur-md border-b border-[var(--border-hairline)] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <div className="hidden sm:inline-flex lg:hidden shrink-0">
              <Logo variant="lockup" size="sm" isAuthenticated onNavigate={onNavigate} />
            </div>
            <div className="inline-flex sm:hidden shrink-0">
              <Logo variant="mark" size="sm" isAuthenticated onNavigate={onNavigate} />
            </div>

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
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-base text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:outline-none focus:border-[var(--brand-primary)] min-h-[44px]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isOnline ? (
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--q3-bg)] text-[var(--q3-ink)] text-xs font-semibold"
              >
                <Logo variant="mono" size="sm" decorative className="hidden xl:inline-flex" />
                <WifiOff size={13} />
                <span className="hidden sm:inline">Offline</span>
                {pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}
              </span>
            ) : syncStatus === 'syncing' ? (
              <span
                role="status"
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] text-xs font-semibold"
              >
                Syncing...
              </span>
            ) : (
              <span
                role="status"
                className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--success-bg)] text-[var(--success-ink)] text-xs font-semibold"
              >
                Synced
              </span>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center justify-center transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <button
              type="button"
              onClick={onOpenQuickAdd}
              aria-label="Quick Add"
              className="sm:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white shrink-0 transition-colors"
            >
              <Plus size={18} strokeWidth={2.5} />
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

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-6 xl:px-8 pt-4 sm:pt-7 min-w-0">
          <GlobalQuickAddBar
            onCreateTasks={onCreateTasks}
            onOpenDetailedModal={onOpenQuickAdd}
          />
          {children}
        </main>
      </div>

      {/* Tablet & Mobile Bottom Tab Bar (>=44px targets, 5 core tabs) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-[var(--z-tabbar)] bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-hairline)] px-1.5 pb-[env(safe-area-inset-bottom,0px)]"
        aria-label="Mobile and tablet navigation"
      >
        <div className="max-w-lg mx-auto h-16 grid grid-cols-5 items-center gap-0.5">
          {(
            [
              { route: '/today', label: 'Today', icon: CheckSquare },
              { route: '/matrix', label: 'Matrix', icon: LayoutGrid },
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
                className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors ${
                  active ? 'text-[var(--brand-primary)] font-semibold' : 'text-[var(--ink-muted)]'
                }`}
              >
                <Icon size={20} />
                <span className="text-[11px] mt-0.5 leading-none">{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-expanded={moreOpen}
            aria-controls="mobile-more-sheet"
            className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center rounded-xl transition-colors ${
              moreOpen || MORE_ROUTES.has(route)
                ? 'text-[var(--brand-primary)] font-semibold'
                : 'text-[var(--ink-muted)]'
            }`}
          >
            <MoreHorizontal size={20} />
            <span className="text-[11px] mt-0.5 leading-none">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile & Tablet "More" Bottom Sheet */}
      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-[var(--z-modal)] bg-[#101828]/50 backdrop-blur-xs flex items-end justify-center"
          onClick={() => setMoreOpen(false)}
        >
          <div
            id="mobile-more-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="more-sheet-heading"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[var(--bg-surface)] rounded-t-[20px] border-t border-[var(--border-hairline)] shadow-2xl max-h-[85dvh] overflow-y-auto p-4 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 id="more-sheet-heading" className="text-base font-bold text-[var(--ink-primary)]">
                More Workspace Views
              </h2>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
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
                    className={`min-h-[48px] px-3 py-2.5 rounded-xl border flex items-center gap-2.5 text-sm font-semibold text-left transition-colors ${
                      active
                        ? 'bg-[var(--brand-primary)] border-[var(--brand-primary)] text-white'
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
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] hover:border-[var(--brand-primary)] text-[var(--ink-primary)] flex items-center gap-2.5 text-sm font-semibold text-left transition-colors"
              >
                <MessageSquarePlus size={17} className="shrink-0" />
                <span className="truncate">Feedback / Bug</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
