import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { PaySplitLogo } from '@/components/onboarding/PaySplitLogo';
import { useAuth } from '@/context/useAuth';

const SPLASH_DURATION_MS = 1100;

/**
 * Initial brand splash screen matching Figma Screen 1.
 * Waits briefly while checking saved session tokens, then routes to the next step.
 */
export function SplashPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoadingSession, user } = useAuth();

  useEffect(() => {
    if (isLoadingSession) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (!isAuthenticated) {
        navigate('/login', { replace: true });
        return;
      }

      if (!user?.countryCode || !user?.phoneNumber) {
        navigate('/onboarding/profile', { replace: true });
        return;
      }

      navigate('/dashboard', { replace: true });
    }, SPLASH_DURATION_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [isAuthenticated, isLoadingSession, navigate, user]);

  return (
    <div className="flex min-h-screen w-full justify-center bg-slate-50 sm:items-center sm:p-6">
      <main className="flex min-h-screen w-full max-w-[430px] flex-col items-center justify-center bg-[#1d9bf0] px-6 text-white sm:min-h-[760px] sm:rounded-3xl sm:shadow-sm">
        <PaySplitLogo variant="light" className="size-16" />
        <span className="sr-only">PaySplit</span>
      </main>
    </div>
  );
}
