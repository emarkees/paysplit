import { Clock, GitBranch, Home, Wallet } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { label: 'Home', to: '/dashboard', Icon: Home },
  { label: 'History', to: '/history', Icon: Clock },
  { label: 'Destination', to: '/destinations', Icon: Wallet },
  { label: 'Split Rules', to: '/split-rules', Icon: GitBranch },
];

/**
 * Persistent bottom navigation bar matching the 4-tab Figma Homepage footer:
 * Home, History, Destination, and Split Rules.
 */
export function AppBottomNav() {
  const location = useLocation();

  return (
    <nav
      aria-label="Primary navigation"
      className="sticky bottom-0 z-20 grid grid-cols-4 border-t border-slate-200/80 bg-white/95 px-3 py-2 backdrop-blur-xs"
    >
      {NAV_ITEMS.map(({ label, to, Icon }) => {
        const isActive =
          location.pathname === to ||
          (to !== '/dashboard' && location.pathname.startsWith(`${to}/`));

        return (
          <Link
            key={to}
            to={to}
            className={cn(
              'flex flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-[11px] font-medium transition-colors',
              isActive
                ? 'bg-[#D6EDFD]/45 font-semibold text-[#33A7F5]'
                : 'text-slate-400 hover:text-slate-700',
            )}
          >
            <Icon className="size-4" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
