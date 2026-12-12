import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './schema';
import { tokenStorage } from './token-storage';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || '';

function createAuthMiddleware(getToken: () => string | null): Middleware {
  return {
    async onRequest({ request }) {
      request.headers.set('x-request-id', crypto.randomUUID());
      const token = getToken();
      if (token) {
        request.headers.set('Authorization', `Bearer ${token}`);
      }
      return request;
    },
  };
}

export const customerApi = createClient<paths>({
  baseUrl: API_BASE_URL,
});
customerApi.use(createAuthMiddleware(() => tokenStorage.getCustomerAccessToken()));

export const adminApi = createClient<paths>({
  baseUrl: API_BASE_URL,
});
adminApi.use(createAuthMiddleware(() => tokenStorage.getAdminAccessToken()));

export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}
