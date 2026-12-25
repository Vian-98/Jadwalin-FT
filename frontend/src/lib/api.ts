import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1').replace(/\/$/, '');

/** Backend mengirim path relatif (/api/v1/...); arahkan ke host API karena SPA berjalan di origin berbeda. */
export function resolveApiUrl(url: string): string {
  return url.startsWith('/api/v1/') ? API_BASE_URL + url.slice('/api/v1'.length) : url;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { Accept: 'application/json' },
});

let accessToken: string | null = null;
let refreshPromise: Promise<{ access_token: string; user?: unknown } | null> | null = null;
let expiredHandler: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAuthExpiredHandler(handler: (() => void) | null): void {
  expiredHandler = handler;
}

/** Panggil /auth/refresh dengan single-flight agar banyak request 401 hanya memicu satu refresh. */
export function refreshSession(): Promise<{ access_token: string; user?: unknown } | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post(
        `${API_BASE_URL}/auth/refresh`,
        {},
        { withCredentials: true, headers: { Accept: 'application/json' } },
      )
      .then((res) => {
        const data = res.data?.data ?? null;
        accessToken = data?.access_token ?? null;
        return data as { access_token: string; user?: unknown } | null;
      })
      .catch(() => {
        accessToken = null;
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const status = error.response?.status;
    const url = original?.url ?? '';
    const isAuthCall =
      url.includes('/auth/login') || url.includes('/auth/refresh') || url.includes('/auth/reset-password');

    if (status === 401 && original && !original._retry && !isAuthCall) {
      original._retry = true;
      const session = await refreshSession();
      if (session?.access_token) {
        original.headers.Authorization = `Bearer ${session.access_token}`;
        return api(original);
      }
      expiredHandler?.();
    }

    return Promise.reject(error);
  },
);

export interface ParsedApiError {
  code: string;
  message: string;
  details?: unknown;
  status?: number;
  fieldErrors?: Record<string, string>;
}

export function parseApiError(error: unknown): ParsedApiError {
  if (axios.isAxiosError(error)) {
    const response = error.response;
    const payload = response?.data as
      | { success?: boolean; error?: { code?: string; message?: string; details?: unknown }; message?: string }
      | undefined;

    if (payload?.error) {
      const details = payload.error.details;
      const fieldErrors: Record<string, string> = {};
      if (details && typeof details === 'object' && 'errors' in (details as Record<string, unknown>)) {
        const errors = (details as { errors?: Record<string, string[] | string> }).errors ?? {};
        Object.entries(errors).forEach(([key, value]) => {
          fieldErrors[key] = Array.isArray(value) ? value[0] : String(value);
        });
      }
      return {
        code: payload.error.code ?? 'ERROR',
        message: payload.error.message ?? 'Terjadi kesalahan pada server.',
        details,
        status: response?.status,
        fieldErrors: Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
      };
    }

    if (!response) {
      return {
        code: 'NETWORK_ERROR',
        message: 'Tidak dapat terhubung ke server. Pastikan backend berjalan dan koneksi internet stabil.',
      };
    }

    return {
      code: 'ERROR',
      message: payload?.message ?? `Permintaan gagal (HTTP ${response.status}).`,
      status: response.status,
    };
  }

  if (error instanceof Error) {
    return { code: 'UNKNOWN', message: error.message };
  }

  return { code: 'UNKNOWN', message: 'Terjadi kesalahan yang tidak diketahui.' };
}
