import { cn } from '@/lib/utils';

interface PaySplitLogoProps {
  className?: string;
  /**
   * `"light"` renders a white mark on the blue splash screen;
   * `"brand"` / `"circle"` renders PaySplit primary blue `#33A7F5` mark;
   * `"dark-circle"` renders a `#000000` mark for desktop auth modals.
   */
  variant?: 'light' | 'brand' | 'circle' | 'dark-circle';
}

/**
 * Geometric PaySplit equal-sided rounded octagon split emblem matching
 * the updated Figma logo across mobile Splash, Auth, Onboarding, Landing, and Desktop nav.
 */
export function PaySplitLogo({
  className,
  variant = 'light',
}: PaySplitLogoProps) {
  const fill =
    variant === 'light'
      ? '#FFFFFF'
      : variant === 'dark-circle'
        ? '#000000'
        : '#33A7F5';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-label="PaySplit logo"
      role="img"
      className={cn(
        variant === 'circle' || variant === 'dark-circle'
          ? 'size-8'
          : 'size-16',
        className,
      )}
    >
      {/* Top-left half of equal-sided rounded octagon */}
      <path
        d="M47.27 13.34L43.92 9.98Q41.94 8 39.14 8H24.86Q22.06 8 20.08 9.98L9.98 20.08Q8 22.06 8 24.86V39.14Q8 41.94 9.98 43.92L13.34 47.27Z"
        fill={fill}
      />
      {/* Bottom-right half separated by 45-degree diagonal split */}
      <path
        d="M16.72 50.67L20.08 54.02Q22.06 56 24.86 56H39.14Q41.94 56 43.92 54.02L54.02 43.92Q56 41.94 56 39.14V24.86Q56 22.06 54.02 20.08L50.67 16.72Z"
        fill={fill}
      />
      {/* Top-right protruding diagonal bar tip */}
      <path
        d="M47.27 13.34L51.97 8.64A2.4 2.4 0 0 1 55.37 12.04L50.67 16.72Z"
        fill={fill}
      />
      {/* Bottom-left protruding diagonal bar tip */}
      <path
        d="M16.72 50.67L12.04 55.37A2.4 2.4 0 0 1 8.64 51.97L13.34 47.27Z"
        fill={fill}
      />
    </svg>
  );
}
