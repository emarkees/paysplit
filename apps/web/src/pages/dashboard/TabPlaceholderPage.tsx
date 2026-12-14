import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AppBottomNav } from '@/components/layout/AppBottomNav';
import { Button } from '@/components/ui/button';

interface TabPlaceholderPageProps {
  title: string;
  description: string;
  actionLabel?: string;
  actionTo?: string;
}

/**
 * Clean mobile-first placeholder for the remaining bottom-navigation tabs
 * (`History`, `Destination`, `Split Rules`) until their Figma screens are shared.
 */
export function TabPlaceholderPage({
  title,
  description,
  actionLabel,
  actionTo,
}: TabPlaceholderPageProps) {
  return (
    <div className="flex min-h-screen w-full justify-center bg-slate-100 sm:p-6">
      <div className="flex min-h-screen w-full max-w-[430px] flex-col justify-between overflow-hidden bg-white sm:min-h-[820px] sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-sm">
        <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <h1 className="text-xl font-bold text-slate-900">{title}</h1>
          <p className="mt-2 max-w-xs text-xs leading-relaxed text-slate-500">
            {description}
          </p>

          {actionLabel && actionTo ? (
            <Button
              asChild
              className="mt-6 h-11 gap-1.5 rounded-xl bg-[#33A7F5] px-5 text-xs font-semibold text-white shadow-none hover:bg-[#2396e3]"
            >
              <Link to={actionTo}>
                {actionLabel}
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          ) : null}
        </main>

        <AppBottomNav />
      </div>
    </div>
  );
}
