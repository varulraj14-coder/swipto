import { SwiftooApiClient, resolveMediaUrl, type TokenStorageAdapter } from '@/shared/api-client';

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000';

export const RAZORPAY_KEY_ID = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '';

const ACCESS_TOKEN_KEY = 'swiftoo_web_access_token';
const REFRESH_TOKEN_KEY = 'swiftoo_web_refresh_token';

export const webTokenStorage = {
  getAccessToken: (): string | null => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(ACCESS_TOKEN_KEY);
  },
  getRefreshToken: (): string | null => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(REFRESH_TOKEN_KEY);
  },
  setTokens: (accessToken: string, refreshToken: string): void => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  },
  clearTokens: (): void => {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(ACCESS_TOKEN_KEY);
    window.localStorage.removeItem(REFRESH_TOKEN_KEY);
  },
} satisfies TokenStorageAdapter;

export const webApi = new SwiftooApiClient({
  baseUrl: API_URL,
  tokenStorage: webTokenStorage,
  credentials: 'include',
});

// Aliases preserved for existing customer and admin feature modules
export const customerApi = webApi;
export const adminApi = webApi;
export const deliveryApi = webApi;

export function getProductImageUrl(pathOrUrl: string | null | undefined): string {
  if (!pathOrUrl) return '/placeholder-product.svg';
  const resolved = resolveMediaUrl(pathOrUrl, API_URL);
  return resolved === '/placeholder-product.png' ? '/placeholder-product.svg' : resolved;
}

export function getMediaUrl(pathOrUrl: string | null | undefined): string {
  if (!pathOrUrl) return '';
  return resolveMediaUrl(pathOrUrl, API_URL);
}
