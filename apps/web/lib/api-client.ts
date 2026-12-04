export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

// Legacy keys scrubbed automatically — access & refresh tokens are NEVER persisted in localStorage
export const TOKEN_STORAGE_KEY = 'omniclaim_access_token';
export const REFRESH_TOKEN_STORAGE_KEY = 'omniclaim_refresh_token';
export const SESSION_STORAGE_KEY = 'omniclaim_auth_session_v2';

export const AUTH_EXPIRED_EVENT = 'omniclaim:auth-expired';
export const AUTH_CHANGED_EVENT = 'omniclaim:auth-changed';

export interface ApiResponse<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  errorData?: any;
}

// Short-lived (15m) access token kept strictly in JS memory (XSS-resistant; paired with HttpOnly omniclaim_rt cookie)
let inMemoryAccessToken: string | null = null;

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token || null;
  if (typeof window !== 'undefined') {
    // Scrub any legacy localStorage token artifacts immediately
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  }
}

export function clearAccessToken(): void {
  inMemoryAccessToken = null;
  if (typeof window !== 'undefined') {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  }
}

function buildAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (inMemoryAccessToken) {
    headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
  }

  return headers;
}

let inFlightRefreshPromise: Promise<{ ok: boolean; user?: any; accessToken?: string }> | null = null;

function clearAuthAndNotify() {
  clearAccessToken();
  if (typeof window === 'undefined') return;
  localStorage.removeItem(SESSION_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
}

export async function refreshSessionViaCookie(): Promise<{
  ok: boolean;
  user?: any;
  accessToken?: string;
}> {
  if (typeof window === 'undefined') return { ok: false };

  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async () => {
    try {
      // One-time migration fallback if a user still had a legacy localStorage refresh token before Phase 0 upgrade
      const legacyRt = localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(legacyRt ? { refreshToken: legacyRt } : {}),
        cache: 'no-store',
      });
      // Always scrub legacy localStorage keys regardless of outcome
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);

      if (!res.ok) return { ok: false };
      const json = await res.json();
      if (!json?.accessToken) return { ok: false };

      setAccessToken(json.accessToken);
      if (json.user) {
        const u = json.user;
        localStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify({
            userId: u.id,
            username: u.username,
            userEmail: u.email,
            userName: u.fullName,
            activeRole: u.roleSlug || u.roles?.[0] || 'POLICYHOLDER',
            isMasterLogin: Boolean(u.isMasterLogin),
            bypassAllPermissions: Boolean(u.bypassAllPermissions),
            isAuthenticated: true,
            mustChangePassword: Boolean(u.mustChangePassword),
          }),
        );
      }
      return { ok: true, user: json.user, accessToken: json.accessToken };
    } catch {
      return { ok: false };
    } finally {
      inFlightRefreshPromise = null;
    }
  })();

  return inFlightRefreshPromise;
}

async function executeFetch<T = any>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<ApiResponse<T>> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: {
      ...buildAuthHeaders(),
      ...(extraHeaders || {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });

  const text = await res.text();
  let json: any = undefined;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = text;
  }

  if (!res.ok) {
    const rawMsg = Array.isArray(json?.message)
      ? json.message.join(', ')
      : json?.message || json?.detail || `HTTP ${res.status}`;
    return {
      ok: false,
      status: res.status,
      error: rawMsg,
      errorData: json,
    };
  }

  return { ok: true, status: res.status, data: json as T };
}

export async function apiRequest<T = any>(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<ApiResponse<T>> {
  try {
    const first = await executeFetch<T>(method, path, body, extraHeaders);

    if (
      !first.ok &&
      first.status === 401 &&
      typeof window !== 'undefined' &&
      !path.startsWith('/api/v1/auth/login') &&
      !path.startsWith('/api/v1/auth/refresh') &&
      !path.startsWith('/api/v1/auth/logout')
    ) {
      const refreshed = await refreshSessionViaCookie();
      if (refreshed.ok) {
        return await executeFetch<T>(method, path, body, extraHeaders);
      }
      clearAuthAndNotify();
    }

    return first;
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: (err as Error).message || 'Network error',
    };
  }
}
