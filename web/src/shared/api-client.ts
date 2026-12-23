import { io, Socket } from 'socket.io-client';
import type {
  AuthTokensDto,
  UserDto,
  CategoryDto,
  ProductDto,
  OrderDto,
  BannerDto,
  ReviewDto,
  DeliveryStatsDto,
  AdminDashboardStatsDto,
  AdminAnalyticsDto,
  DailySettlementDto,
} from './types';

export interface TokenStorageAdapter {
  getAccessToken(): Promise<string | null> | string | null;
  getRefreshToken(): Promise<string | null> | string | null;
  setTokens(accessToken: string, refreshToken: string): Promise<void> | void;
  clearTokens(): Promise<void> | void;
}

export interface ApiClientConfig {
  baseUrl: string;
  tokenStorage?: TokenStorageAdapter;
  credentials?: 'include' | 'omit' | 'same-origin';
  onUnauthorized?: () => void;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class SwiftooApiClient {
  private refreshPromise: Promise<boolean> | null = null;

  constructor(private readonly config: ApiClientConfig) {}

  private async getAuthHeaders(): Promise<Record<string, string>> {
    const token = await this.config.tokenStorage?.getAccessToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  async request<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
    const url = `${this.config.baseUrl.replace(/\/$/, '')}${path}`;
    const authHeaders = await this.getAuthHeaders();
    const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;

    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...authHeaders,
      ...((init.headers as Record<string, string>) ?? {}),
    };

    const response = await fetch(url, {
      ...init,
      headers,
      credentials: this.config.credentials ?? 'include',
    });

    if (response.status === 401 && retry && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
      const refreshed = await this.tryRefreshToken();
      if (refreshed) {
        return this.request<T>(path, init, false);
      }
      await this.config.tokenStorage?.clearTokens();
      this.config.onUnauthorized?.();
    }

    const text = await response.text();
    const json = text ? (JSON.parse(text) as Record<string, unknown>) : {};

    if (!response.ok) {
      const msg = typeof json.message === 'string' ? json.message : `Request failed (${response.status})`;
      throw new ApiError(msg, response.status, json);
    }

    return json as T;
  }

  private async tryRefreshToken(): Promise<boolean> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      try {
        const refreshToken = await this.config.tokenStorage?.getRefreshToken();
        const url = `${this.config.baseUrl.replace(/\/$/, '')}/auth/refresh`;
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: this.config.credentials ?? 'include',
          body: JSON.stringify(refreshToken ? { refreshToken } : {}),
        });
        if (!response.ok) return false;
        const data = (await response.json()) as { accessToken?: string; refreshToken?: string };
        if (data.accessToken && data.refreshToken) {
          await this.config.tokenStorage?.setTokens(data.accessToken, data.refreshToken);
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>(path, { method: 'GET' });
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    return this.request<T>(path, {
      method: 'POST',
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  }

  put<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, {
      method: 'PUT',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    return this.request<T>(path, {
      method: 'PATCH',
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>(path, { method: 'DELETE' });
  }

  // Typed helper methods for key endpoints
  login(body: { email: string; password: string; role?: string }) {
    return this.post<{ success: true } & AuthTokensDto>('/auth/login', body);
  }

  register(body: { name: string; email: string; phone: string; password: string }) {
    return this.post<{ success: true } & AuthTokensDto>('/auth/register', body);
  }

  logout() {
    return this.post<{ success: true }>('/auth/logout', {});
  }

  me() {
    return this.get<{ success: true; user: UserDto }>('/auth/me');
  }

  getCategories() {
    return this.get<{ success: true; categories: CategoryDto[] }>('/categories');
  }

  getBanners() {
    return this.get<{ success: true; banners: BannerDto[] }>('/banners');
  }

  getProducts(params?: Record<string, string | number | boolean | undefined>) {
    const search = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '') search.set(k, String(v));
      }
    }
    const qs = search.toString();
    return this.get<{
      success: true;
      products: ProductDto[];
      total: number;
      subCategories?:string[];
      totalPages: number;
      currentPage: number;
    }>(`/products${qs ? `?${qs}` : ''}`);
  }

  getProductById(id: string) {
    return this.get<{ success: true; product: ProductDto; reviews: ReviewDto[] }>(`/products/${id}`);
  }

  getRelatedProducts(id: string) {
    return this.get<{ success: true; products: ProductDto[] }>(`/products/${id}/related`);
  }

  getMyOrders() {
    return this.get<{ success: true; orders: OrderDto[] }>('/orders/my');
  }

  getOrderById(id: string) {
    return this.get<{ success: true; order: OrderDto }>(`/orders/${id}`);
  }

  getDeliveryStats() {
    return this.get<{ success: true; stats: DeliveryStatsDto }>('/delivery/stats');
  }

  getAdminDashboardStats() {
    return this.get<{ success: true; stats: AdminDashboardStatsDto }>('/admin/dashboard/stats');
  }

  getAdminAnalytics(range: string) {
    return this.get<{ success: true } & AdminAnalyticsDto>(`/admin/analytics?range=${encodeURIComponent(range)}`);
  }

  getDailySettlementHistory(date?: string) {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return this.get<{ success: true; settlements: DailySettlementDto[] }>(
      `/admin/daily-closing/history${qs}`,
    );
  }
}

export function createSwiftooSocket(socketUrl: string, token?: string | null): Socket {
  return io(socketUrl, {
    transports: ['websocket', 'polling'],
    auth: token ? { token } : undefined,
    withCredentials: true,
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
  });
}

export function resolveMediaUrl(pathOrUrl: string | null | undefined, apiBaseUrl: string): string {
  if (!pathOrUrl) return '/placeholder-product.png';
  if (
    pathOrUrl.startsWith('http://') ||
    pathOrUrl.startsWith('https://') ||
    pathOrUrl.startsWith('/images/') ||
    pathOrUrl.startsWith('/stitch/') ||
    pathOrUrl.startsWith('/placeholder-')
  ) {
    return pathOrUrl;
  }
  const base = apiBaseUrl.replace(/\/api\/v1\/?$/, '').replace(/\/$/, '');
  const clean = pathOrUrl.replace(/\\/g, '/').replace(/^\/+/, '');
  return clean.startsWith('uploads/') ? `${base}/${clean}` : `${base}/uploads/${clean}`;
}
