export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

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

function buildAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (typeof window !== 'undefined') {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  return headers;
}

let inFlightRefreshPromise: Promise<boolean> | null = null;

function clearAuthAndNotify() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
  localStorage.removeItem(SESSION_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent(AUTH_EXPIRED_EVENT));
}

async function tryRefreshAccessToken(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const refreshToken = localStorage.getItem(REFRESH_TOKEN_STORAGE_KEY);
  if (!refreshToken) return false;

  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
      if (!res.ok) return false;
      const json = await res.json();
      if (!json?.accessToken) return false;
      localStorage.setItem(TOKEN_STORAGE_KEY, json.accessToken);
      if (json.refreshToken) {
        localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, json.refreshToken);
      }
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
      return true;
    } catch {
      return false;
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
      const refreshed = await tryRefreshAccessToken();
      if (refreshed) {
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
