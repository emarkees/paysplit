import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/useAuth';
import { PaySplitLogo } from './PaySplitLogo';

/**
 * Guards customer-only routes until the initial auth session check completes.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoadingSession } = useAuth();
  const location = useLocation();

  if (isLoadingSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-white">
        <PaySplitLogo variant="brand" className="size-12 animate-pulse" />
        <p className="text-[14px] text-slate-500">Loading your PaySplit session...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
