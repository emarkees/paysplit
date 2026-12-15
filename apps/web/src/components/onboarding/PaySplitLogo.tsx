import { cn } from '@/lib/utils';

interface PaySplitLogoProps {
  className?: string;
  /**
   * `"light"` renders a white mark on the blue splash screen;
   * `"brand"` renders PaySplit blue wedges;
   * `"circle"` renders a `#33A7F5` circle with diagonal split cut for desktop nav;
   * `"dark-circle"` renders a `#000000` circle with white diagonal split cut for desktop auth modals.
   */
  variant?: 'light' | 'brand' | 'circle' | 'dark-circle';
}

/**
 * Geometric PaySplit emblem matching the Splash screen and Desktop Landing marks in Figma.
 */
export function PaySplitLogo({
  className,
  variant = 'light',
}: PaySplitLogoProps) {
  if (variant === 'circle' || variant === 'dark-circle') {
    const circleFill = variant === 'dark-circle' ? '#000000' : '#33A7F5';
    const cutStroke = variant === 'dark-circle' ? '#FFFFFF' : '#06121D';

    return (
      <svg
        viewBox="0 0 32 32"
        fill="none"
        aria-label="PaySplit logo"
        role="img"
        className={cn('size-8', className)}
      >
        <circle cx="16" cy="16" r="15" fill={circleFill} />
        <path
          d="M9.5 22.5L22.5 9.5"
          stroke={cutStroke}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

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
