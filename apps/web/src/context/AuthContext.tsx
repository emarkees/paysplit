import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  fetchCurrentCustomer,
  loginCustomer,
  logoutCustomer,
  refreshCustomerSession,
  type CustomerUser,
} from '@/api/auth-api';
import { ApiClientError } from '@/api/api-error';
import { tokenStorage, type RememberedCustomer } from '@/api/token-storage';
import { AuthContext } from './auth-context-value';

/**
 * Provides customer authentication state across the app and restores
 * an active session from saved tokens on initial page load.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CustomerUser | null>(null);
  const [rememberedCustomer, setRememberedCustomer] =
    useState<RememberedCustomer | null>(() =>
      tokenStorage.getRememberedCustomer(),
    );
  const [isLoadingSession, setIsLoadingSession] = useState<boolean>(() =>
    Boolean(
      tokenStorage.getCustomerAccessToken() ||
        tokenStorage.getCustomerRefreshToken(),
    ),
  );

  const loadCustomerProfile =
    useCallback(async (): Promise<CustomerUser | null> => {
      const accessToken = tokenStorage.getCustomerAccessToken();
      const refreshToken = tokenStorage.getCustomerRefreshToken();

      if (!accessToken && !refreshToken) {
        setUser(null);
        return null;
      }

      try {
        const profile = await fetchCurrentCustomer();
        setUser(profile);
        return profile;
      } catch (err) {
        // Attempt one transparent token refresh when the short-lived access JWT has expired.
        const isUnauthorized =
          err instanceof ApiClientError && err.status === 401;
        if (isUnauthorized && refreshToken) {
          try {
            const renewed = await refreshCustomerSession(refreshToken);
            tokenStorage.setCustomerTokens(
              renewed.accessToken,
              renewed.refreshToken,
            );
            const profile = await fetchCurrentCustomer();
            setUser(profile);
            return profile;
          } catch {
            // Fall through to clearing invalid session tokens.
          }
        }

        tokenStorage.clearCustomerTokens();
        setUser(null);
        return null;
      }
    }, []);

  useEffect(() => {
    let active = true;

    async function hydrateSession() {
      await loadCustomerProfile();
      if (active) {
        setIsLoadingSession(false);
      }
    }

    if (isLoadingSession) {
      void hydrateSession();
    }

    return () => {
      active = false;
    };
  }, [isLoadingSession, loadCustomerProfile]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<CustomerUser> => {
      const session = await loginCustomer({ email, password });

      tokenStorage.setCustomerTokens(session.accessToken, session.refreshToken);

      const remembered = {
        firstName: session.user.firstName,
        email: session.user.email,
      };
      tokenStorage.setRememberedCustomer(remembered);

      setRememberedCustomer(remembered);
      setUser(session.user);
      return session.user;
    },
    [],
  );

  const signOut = useCallback(async () => {
    const refreshToken = tokenStorage.getCustomerRefreshToken();
    tokenStorage.clearCustomerTokens();
    setUser(null);

    if (refreshToken) {
      try {
        await logoutCustomer(refreshToken);
      } catch {
        // Local tokens are already cleared; ignore network errors during sign-out.
      }
    }
  }, []);

  const clearRememberedCustomer = useCallback(() => {
    tokenStorage.clearRememberedCustomer();
    setRememberedCustomer(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        rememberedCustomer,
        isLoadingSession,
        isAuthenticated: user !== null,
        signIn,
        signOut,
        refreshUser: loadCustomerProfile,
        clearRememberedCustomer,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
