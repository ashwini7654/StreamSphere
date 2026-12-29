import type { AuthResponse } from '@/types/api';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
export const MEDIA_PY_BASE_URL =
  process.env.NEXT_PUBLIC_MEDIA_PY_URL || 'http://localhost:8000';

const ACCESS_TOKEN_KEY = 'streamsphere_access_token';
const REFRESH_TOKEN_KEY = 'streamsphere_refresh_token';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly requestId?: string;
  public readonly details?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    requestId?: string,
    details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

export function getStoredTokens(): {
  accessToken: string | null;
  refreshToken: string | null;
} {
  if (typeof window === 'undefined') {
    return { accessToken: null, refreshToken: null };
  }
  return {
    accessToken: window.localStorage.getItem(ACCESS_TOKEN_KEY),
    refreshToken: window.localStorage.getItem(REFRESH_TOKEN_KEY),
  };
}

export function setStoredTokens(accessToken: string, refreshToken: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
}

export function clearStoredTokens(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(REFRESH_TOKEN_KEY);
}

function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

let refreshPromise: Promise<string | null> | null = null;

async function attemptTokenRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    const { refreshToken } = getStoredTokens();
    if (!refreshToken) return null;

    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-request-id': generateRequestId(),
        },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) {
        clearStoredTokens();
        return null;
      }
      const data = (await res.json()) as AuthResponse;
      setStoredTokens(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean; baseUrl?: string } = {}
): Promise<T> {
  const { skipAuth = false, baseUrl = API_BASE_URL, headers, ...rest } = options;
  const { accessToken } = getStoredTokens();
  const requestId = generateRequestId();

  const buildHeaders = (token: string | null) => {
    const h = new Headers(headers);
    if (!h.has('Content-Type') && rest.body && !(rest.body instanceof FormData)) {
      h.set('Content-Type', 'application/json');
    }
    h.set('x-request-id', requestId);
    if (!skipAuth && token) {
      h.set('Authorization', `Bearer ${token}`);
    }
    return h;
  };

  let res = await fetch(`${baseUrl}${path}`, {
    ...rest,
    headers: buildHeaders(accessToken),
  });

  if (res.status === 401 && !skipAuth && baseUrl === API_BASE_URL) {
    const nextToken = await attemptTokenRefresh();
    const freshToken = getStoredTokens().accessToken || nextToken;
    if (freshToken) {
      res = await fetch(`${baseUrl}${path}`, {
        ...rest,
        headers: buildHeaders(freshToken),
      });
    }
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const contentType = res.headers.get('content-type') || '';
  const body = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : await res.text().catch(() => null);

  if (!res.ok) {
    const errObj = body?.error || body?.detail || {};
    throw new ApiError(
      res.status,
      errObj.code || `HTTP_${res.status}`,
      errObj.message || res.statusText || 'Request failed',
      errObj.requestId || res.headers.get('x-request-id') || requestId,
      errObj.details
    );
  }

  return body as T;
}

export function mediaFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  return apiFetch<T>(path, { ...options, baseUrl: MEDIA_PY_BASE_URL, skipAuth: true });
}
