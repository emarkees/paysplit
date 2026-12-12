const CUSTOMER_ACCESS_KEY = 'paysplit_customer_access_token';
const CUSTOMER_REFRESH_KEY = 'paysplit_customer_refresh_token';
const REMEMBERED_CUSTOMER_KEY = 'paysplit_remembered_customer';
const ADMIN_ACCESS_KEY = 'paysplit_admin_access_token';
const ADMIN_REFRESH_KEY = 'paysplit_admin_refresh_token';

/**
 * Minimal non-sensitive identity shown on the returning-user Login screen
 * (supports the Figma "Not <FirstName>? Switch Account" flow without caching secrets).
 */
export interface RememberedCustomer {
  firstName: string;
  email: string;
}

export const tokenStorage = {
  getCustomerAccessToken(): string | null {
    return localStorage.getItem(CUSTOMER_ACCESS_KEY);
  },
  getCustomerRefreshToken(): string | null {
    return localStorage.getItem(CUSTOMER_REFRESH_KEY);
  },
  setCustomerTokens(accessToken: string, refreshToken: string): void {
    localStorage.setItem(CUSTOMER_ACCESS_KEY, accessToken);
    localStorage.setItem(CUSTOMER_REFRESH_KEY, refreshToken);
  },
  clearCustomerTokens(): void {
    localStorage.removeItem(CUSTOMER_ACCESS_KEY);
    localStorage.removeItem(CUSTOMER_REFRESH_KEY);
  },

  getRememberedCustomer(): RememberedCustomer | null {
    const raw = localStorage.getItem(REMEMBERED_CUSTOMER_KEY);
    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<RememberedCustomer>;
      if (
        typeof parsed.firstName === 'string' &&
        typeof parsed.email === 'string' &&
        parsed.email.length > 0
      ) {
        return {
          firstName: parsed.firstName,
          email: parsed.email,
        };
      }
      return null;
    } catch {
      return null;
    }
  },
  setRememberedCustomer(customer: RememberedCustomer): void {
    localStorage.setItem(REMEMBERED_CUSTOMER_KEY, JSON.stringify(customer));
  },
  clearRememberedCustomer(): void {
    localStorage.removeItem(REMEMBERED_CUSTOMER_KEY);
  },

  getAdminAccessToken(): string | null {
    return localStorage.getItem(ADMIN_ACCESS_KEY);
  },
  getAdminRefreshToken(): string | null {
    return localStorage.getItem(ADMIN_REFRESH_KEY);
  },
  setAdminTokens(accessToken: string, refreshToken: string): void {
    localStorage.setItem(ADMIN_ACCESS_KEY, accessToken);
    localStorage.setItem(ADMIN_REFRESH_KEY, refreshToken);
  },
  clearAdminTokens(): void {
    localStorage.removeItem(ADMIN_ACCESS_KEY);
    localStorage.removeItem(ADMIN_REFRESH_KEY);
  },
};
