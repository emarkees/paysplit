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
 * Floating capsule bottom navigation bar matching the 4-tab Figma `App Design`
 * footer (`358x80`, rounded-[40px], active tab inside a soft circular highlight).
 */
export function AppBottomNav() {
  const location = useLocation();

  return (
    <div className="pointer-events-none sticky bottom-0 z-20 px-4 pb-3 pt-2">
      <nav
        aria-label="Primary navigation"
        className="pointer-events-auto grid grid-cols-4 gap-1 rounded-[40px] border border-slate-200/90 bg-white/95 p-2 shadow-[0_6px_24px_rgba(15,23,42,0.08)] backdrop-blur-md"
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
                'flex flex-col items-center justify-center gap-0.5 rounded-[32px] py-2 text-[11px] font-medium transition-all',
                isActive
                  ? 'bg-[#EBF6FE] font-semibold text-[#33A7F5] shadow-2xs'
                  : 'text-slate-400 hover:text-slate-700',
              )}
            >
              <Icon className="size-4" />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
