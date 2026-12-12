import { useContext } from 'react';
import { AuthContext, type AuthContextValue } from './auth-context-value';

/**
 * Convenience hook for reading and updating the signed-in customer session.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return context;
}
