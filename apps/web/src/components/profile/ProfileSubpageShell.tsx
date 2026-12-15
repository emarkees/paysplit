import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface ProfileSubpageShellProps {
  title: string;
  backTo?: string;
  children: ReactNode;
}

/**
 * Shared mobile frame and back-navigation header for Profile & Settings views.
 */
export function ProfileSubpageShell({
  title,
  backTo = '/profile',
  children,
}: ProfileSubpageShellProps) {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen w-full justify-center bg-[#F7F7F7] sm:p-6">
      <main className="flex min-h-screen w-full max-w-[430px] flex-col bg-[#F7F7F7] px-5 pb-8 pt-6 sm:min-h-[820px] sm:rounded-3xl sm:border sm:border-slate-200 sm:bg-white sm:shadow-sm">
        <header className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate(backTo)}
            aria-label={`Back from ${title}`}
            className="inline-flex size-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-2xs transition-colors hover:bg-slate-100"
          >
            <ArrowLeft className="size-4" />
          </button>

          <h1 className="text-[20px] font-semibold leading-[28px] text-slate-900">
            {title}
          </h1>

          <div className="size-9" aria-hidden="true" />
        </header>

        <div className="mt-6 flex flex-1 flex-col">{children}</div>
      </main>
    </div>
  );
}
