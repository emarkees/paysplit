import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SuccessBadgeProps {
  className?: string;
}

/**
 * Circular confirmation emblem using the Figma Badge 2 specification:
 * linear gradient `#000000` -> `#33A7F5`, 5px crisp outer border, and check icon.
 */
export function SuccessBadge({ className }: SuccessBadgeProps) {
  return (
    <div
      className={cn(
        'flex size-28 items-center justify-center rounded-full border-[5px] border-white bg-gradient-to-b from-[#000000] to-[#33A7F5] shadow-lg shadow-sky-500/20',
        className,
      )}
    >
      <Check className="size-12 stroke-[3.2] text-white" />
    </div>
  );
}
