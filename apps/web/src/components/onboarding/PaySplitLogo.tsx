import { cn } from '@/lib/utils';

interface PaySplitLogoProps {
  className?: string;
  /** `"light"` renders a white mark on the blue splash screen; `"brand"` renders PaySplit blue. */
  variant?: 'light' | 'brand';
}

/**
 * Geometric PaySplit emblem matching the Splash screen mark in Figma.
 */
export function PaySplitLogo({
  className,
  variant = 'light',
}: PaySplitLogoProps) {
  const fill = variant === 'light' ? '#ffffff' : '#1d9bf0';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-label="PaySplit logo"
      role="img"
      className={cn('size-16', className)}
    >
      {/* Top-left wedge of the split coin/badge */}
      <path
        d="M46.5 14.5C37.2 7.4 23.8 8.3 15.6 16.8C8.3 24.4 7.7 36.1 13.7 44.3L46.5 14.5Z"
        fill={fill}
      />
      {/* Bottom-right wedge separated by the clean diagonal split channel */}
      <path
        d="M17.5 49.5C26.8 56.6 40.2 55.7 48.4 47.2C55.7 39.6 56.3 27.9 50.3 19.7L17.5 49.5Z"
        fill={fill}
      />
    </svg>
  );
}
