import { Bell, ChevronDown, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PaySplitLogo } from '@/components/onboarding/PaySplitLogo';
import { useAuth } from '@/context/useAuth';
import { cn } from '@/lib/utils';

export type WebNavTab = 'dashboard' | 'history' | 'destinations' | 'splits';

interface WebTopNavProps {
  activeTab?: WebNavTab;
}

const NAV_ITEMS: Array<{ id: WebNavTab; label: string; to: string }> = [
  { id: 'dashboard', label: 'Dashboard', to: '/dashboard' },
  { id: 'history', label: 'Transactions', to: '/history' },
  { id: 'destinations', label: 'My Wallet', to: '/destinations' },
  { id: 'splits', label: 'Split Rules', to: '/split-rules' },
];

/**
 * Shared desktop top navigation bar matching the Figma Web App shell (`1440px` container).
 * Hidden below `md` where mobile pages keep their bottom navigation and compact headers.
 */
export function WebTopNav({ activeTab = 'dashboard' }: WebTopNavProps) {
  const { user } = useAuth();
  const displayName = user?.firstName?.trim() || 'Account';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-30 hidden border-b border-[#EAECF0] bg-white md:block">
      <div className="mx-auto flex h-[72px] w-full max-w-[1440px] items-center justify-between px-6 lg:px-9">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
        >
          <PaySplitLogo variant="circle" className="size-7 shrink-0" />
          <span className="text-[18px] font-semibold tracking-tight text-slate-900">
            Paysplit
          </span>
        </Link>

        <nav
          aria-label="Desktop workspace navigation"
          className="flex h-full items-center gap-7 lg:gap-9"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = item.id === activeTab;
            return (
              <Link
                key={item.id}
                to={item.to}
                className={cn(
                  'inline-flex h-full items-center border-b-2 text-[14px] transition-colors',
                  isActive
                    ? 'border-[#33A7F5] font-medium text-slate-900'
                    : 'border-transparent font-normal text-slate-500 hover:text-slate-900',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            to="/notifications"
            aria-label="Notifications"
            className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <Bell className="size-4" aria-hidden="true" />
          </Link>

          <Link
            to="/history"
            aria-label="Search transactions"
            className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <Search className="size-4" aria-hidden="true" />
          </Link>

          <Link
            to="/profile"
            className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200 bg-white pl-1 pr-3 text-[13px] font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <span className="flex size-7 items-center justify-center rounded-full bg-[#33A7F5]/15 text-[12px] font-semibold text-[#1F6493]">
              {initial}
            </span>
            <span>{displayName}</span>
            <ChevronDown className="size-3.5 text-slate-400" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </header>
  );
}
