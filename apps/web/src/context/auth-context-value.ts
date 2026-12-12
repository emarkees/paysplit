import { createContext } from 'react';
import type { CustomerUser } from '@/api/auth-api';
import type { RememberedCustomer } from '@/api/token-storage';

export interface AuthContextValue {
  user: CustomerUser | null;
  rememberedCustomer: RememberedCustomer | null;
  isLoadingSession: boolean;
  isAuthenticated: boolean;
  signIn: (email: string, password: string) => Promise<CustomerUser>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<CustomerUser | null>;
  clearRememberedCustomer: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
