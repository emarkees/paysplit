const CUSTOMER_ACCESS_KEY = 'paysplit_customer_access_token';
const CUSTOMER_REFRESH_KEY = 'paysplit_customer_refresh_token';
const ADMIN_ACCESS_KEY = 'paysplit_admin_access_token';
const ADMIN_REFRESH_KEY = 'paysplit_admin_refresh_token';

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
