import { RoutePath } from '../types/rewind';

export interface LogoProps {
  variant?: 'mark' | 'lockup' | 'mono';
  size?: 'sm' | 'md' | 'lg';
  decorative?: boolean;
  isAuthenticated?: boolean;
  onNavigate?: (route: RoutePath) => void;
  className?: string;
}

const MARK_SIZES: Record<'sm' | 'md' | 'lg', number> = {
  sm: 20, // >= 16px minimum rule
  md: 26,
  lg: 32,
};

const TEXT_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-[15px]',
  md: 'text-[18px]',
  lg: 'text-[22px]',
};

export function Logo({
  variant = 'lockup',
  size = 'md',
  decorative = false,
  isAuthenticated = false,
  onNavigate,
  className = '',
}: LogoProps) {
  const iconPx = MARK_SIZES[size];
  const isMono = variant === 'mono';
  const strokeColor = isMono ? 'currentColor' : '#93EA9A';
  const boxSize = size === 'sm' ? 'w-7 h-7 rounded-[9px]' : size === 'lg' ? 'w-10 h-10 rounded-[12px]' : 'w-8 h-8 rounded-[10px]';

  const svgMark = (
    <svg
      width={Math.round(iconPx * 0.78)}
      height={Math.round(iconPx * 0.78)}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M8.6 23.4A10.5 10.5 0 1 0 8.6 8.6"
        stroke={strokeColor}
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d="M7.8 4.9L7.6 9.6L12.3 9.2"
        stroke={strokeColor}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.2 16.4L15.1 19.3L20.8 12.6"
        stroke={strokeColor}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );

  const framedMark = isMono ? (
    svgMark
  ) : (
    <span
      className={`${boxSize} bg-[#1C1D21] dark:bg-[#25204A] border border-transparent dark:border-[var(--lavender-border)] inline-flex items-center justify-center shrink-0 shadow-xs`}
    >
      {svgMark}
    </span>
  );

  const content =
    variant === 'mark' ? (
      <span className={`inline-flex items-center justify-center min-w-[16px] min-h-[16px] ${className}`}>
        {framedMark}
      </span>
    ) : (
      <span
        className={`inline-flex items-center gap-2.5 min-w-[96px] select-none ${className}`}
      >
        {framedMark}
        <span
          className={`font-bold tracking-[-0.03em] leading-none ${TEXT_CLASSES[size]} ${
            isMono ? 'text-current' : 'text-[var(--ink-primary)]'
          }`}
        >
          Rewind
        </span>
      </span>
    );

  if (decorative || !onNavigate) {
    return (
      <span
        aria-hidden={decorative ? 'true' : undefined}
        aria-label={decorative ? undefined : 'Rewind'}
        className="inline-flex items-center"
      >
        {content}
      </span>
    );
  }

  const targetRoute: RoutePath = isAuthenticated ? '/today' : '/';

  return (
    <button
      type="button"
      onClick={() => onNavigate(targetRoute)}
      aria-label="Rewind"
      className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl px-1.5 -mx-1.5 focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] transition-opacity hover:opacity-90 shrink-0"
    >
      {content}
    </button>
  );
}
